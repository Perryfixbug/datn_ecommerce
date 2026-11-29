import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import type { z } from "zod"
import type {
  ShopNotificationsGetNotificationResponse,
  ShopNotificationsListNotificationsQueryParams,
  ShopNotificationsListNotificationsResponse,
  ShopNotificationsMarkAllNotificationsReadResponse,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { Prisma } from "../../../generated/prisma/client.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import type { NotificationTargetKind } from "./notification-writer.service.js"

export type NotificationQuery = z.infer<
  typeof ShopNotificationsListNotificationsQueryParams
>
type Page = z.infer<typeof ShopNotificationsListNotificationsResponse>
type Detail = z.infer<typeof ShopNotificationsGetNotificationResponse>
type Tx = Prisma.TransactionClient

const MAX_ID = 9223372036854775807n
const ID = "[1-9][0-9]{0,18}"
const KINDS: NotificationTargetKind[] = [
  "order",
  "return",
  "review",
  "conversation",
  "case",
  "wallet",
  "product",
  "store",
]

const select = {
  idThongBao: true,
  loai: true,
  tieuDe: true,
  noiDung: true,
  daDoc: true,
  thoiGianGui: true,
  doiTuongLienQuan: true,
  loaiDoiTuong: true,
} satisfies Prisma.ThongBaoSelect
type Row = Prisma.ThongBaoGetPayload<{ select: typeof select }>

function item(row: Row) {
  return {
    id: row.idThongBao.toString(),
    type: row.loai as Detail["type"],
    title: row.tieuDe,
    content: row.noiDung,
    read: row.daDoc,
    sentAt: row.thoiGianGui.toISOString(),
  }
}

// Tách các thành phần bigint của ID đích; trả null khi sai định dạng hoặc vượt miền.
function ids(value: string, pattern: RegExp): bigint[] | null {
  const match = pattern.exec(value)
  if (!match) return null
  const parts = match.slice(1).map((part) => BigInt(part))
  return parts.some((part) => part > MAX_ID) ? null : parts
}

const pair = new RegExp(`^(${ID}):(${ID})$`)
const single = new RegExp(`^(${ID})$`)

function notificationId(value: string) {
  const id = BigInt(value)
  if (id > MAX_ID)
    throw new BadRequestException({
      code: "VALIDATION_ERROR",
      message: "ID thông báo không hợp lệ",
    })
  return id
}

@Injectable()
export class ShopNotificationsService {
  constructor(private readonly db: PrismaService) {}

  async list(userId: bigint, query: NotificationQuery): Promise<Page> {
    let cursor: { at: Date; id: bigint } | null = null
    if (query.cursor) {
      const [at, rawId] = query.cursor.split("|")
      cursor = { at: new Date(at!), id: BigInt(rawId!) }
      if (Number.isNaN(cursor.at.getTime()) || cursor.id > MAX_ID)
        throw new BadRequestException({
          code: "VALIDATION_ERROR",
          message: "Cursor không hợp lệ",
        })
    }
    const where: Prisma.ThongBaoWhereInput = {
      idNguoiDung: userId,
      daDoc: query.read,
      OR: cursor
        ? [
            { thoiGianGui: { lt: cursor.at } },
            { thoiGianGui: cursor.at, idThongBao: { lt: cursor.id } },
          ]
        : undefined,
    }
    return this.db.$transaction(
      async (tx) => {
        const [rows, unreadCount] = await Promise.all([
          tx.thongBao.findMany({
            where,
            orderBy: [{ thoiGianGui: "desc" }, { idThongBao: "desc" }],
            take: query.limit + 1,
            select,
          }),
          tx.thongBao.count({ where: { idNguoiDung: userId, daDoc: false } }),
        ])
        const last = rows.length > query.limit ? rows[query.limit - 1] : null
        return {
          items: rows.slice(0, query.limit).map(item),
          unreadCount,
          nextCursor: last
            ? `${last.thoiGianGui.toISOString()}|${last.idThongBao}`
            : null,
        }
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
    )
  }

  // R-06: GET chỉ đọc, không đổi trạng thái đã đọc.
  async detail(userId: bigint, rawId: string): Promise<Detail> {
    const id = notificationId(rawId)
    return this.db.$transaction(async (tx) => {
      const row = await this.find(tx, userId, id)
      return this.withTarget(tx, userId, row)
    })
  }

  async markRead(userId: bigint, rawId: string): Promise<Detail> {
    const id = notificationId(rawId)
    return this.db.$transaction(async (tx) => {
      await tx.thongBao.updateMany({
        where: { idThongBao: id, idNguoiDung: userId, daDoc: false },
        data: { daDoc: true },
      })
      const row = await this.find(tx, userId, id)
      return this.withTarget(tx, userId, row)
    })
  }

  // Chỉ đánh dấu thông báo có sentAt không muộn hơn lúc bắt đầu xử lý (C-053).
  async markAll(
    userId: bigint
  ): Promise<
    z.infer<typeof ShopNotificationsMarkAllNotificationsReadResponse>
  > {
    const startedAt = new Date()
    const result = await this.db.thongBao.updateMany({
      where: {
        idNguoiDung: userId,
        daDoc: false,
        thoiGianGui: { lte: startedAt },
      },
      data: { daDoc: true },
    })
    return { updatedCount: result.count }
  }

  private async find(tx: Tx, userId: bigint, id: bigint) {
    const row = await tx.thongBao.findFirst({
      where: { idThongBao: id, idNguoiDung: userId },
      select,
    })
    if (!row)
      throw new NotFoundException({
        code: "NOT_FOUND",
        message: "Không tìm thấy thông báo",
      })
    return row
  }

  private async withTarget(tx: Tx, userId: bigint, row: Row): Promise<Detail> {
    const kind = row.loaiDoiTuong as NotificationTargetKind | null
    const id = row.doiTuongLienQuan
    const visible =
      kind && id && KINDS.includes(kind)
        ? await this.canView(tx, userId, kind, id)
        : false
    return { ...item(row), target: visible ? { kind: kind!, id: id! } : null }
  }

  // Xác minh độc lập quyền xem đối tượng đích trước khi trả điều hướng (R-06).
  private async canView(
    tx: Tx,
    userId: bigint,
    kind: NotificationTargetKind,
    id: string
  ): Promise<boolean> {
    const own = { idNguoiMua: userId }
    if (kind === "order" || kind === "return") {
      const parts = ids(id, pair)
      if (!parts) return false
      const [idDonHang, idCuaHang] = parts as [bigint, bigint]
      return kind === "order"
        ? (await tx.donHangRieng.count({
            where: { idDonHang, idCuaHang, donHang: own },
          })) > 0
        : (await tx.hoanHang.count({
            where: { idDonHang, idCuaHang, donHangRieng: { donHang: own } },
          })) > 0
    }
    if (kind === "conversation") {
      const parts = ids(id, pair)
      if (!parts || parts[0] !== userId) return false
      return (
        (await tx.cuocTroChuyen.count({
          where: { idNguoiMua: userId, idCuaHang: parts[1]! },
        })) > 0
      )
    }
    if (kind === "review") {
      // product:<orderId>:<storeId>:<variantId> (R-25).
      const product = ids(id.replace(/^product:/, ""), /^(\d+):(\d+):(\d+)$/)
      if (id.startsWith("product:") && product)
        return (
          (await tx.danhGia.count({
            where: {
              idDonHang: product[0]!,
              idCuaHang: product[1]!,
              idBienThe: product[2]!,
              chiTietDonHang: { donHangRieng: { donHang: own } },
            },
          })) > 0
        )
      const store = ids(id.replace(/^store:/, ""), pair)
      if (id.startsWith("store:") && store)
        return (
          (await tx.danhGiaCuaHang.count({
            where: {
              idDonHang: store[0]!,
              idCuaHang: store[1]!,
              donHangRieng: { donHang: own },
            },
          })) > 0
        )
      return false
    }
    if (kind === "case") {
      const [type, ...rest] = id.split(":")
      const parts = ids(rest.join(":"), type === "dispute" ? pair : single)
      if (!parts) return false
      if (type === "complaint")
        return (
          (await tx.khieuNai.count({
            where: { idKhieuNai: parts[0]!, idNguoiGui: userId },
          })) > 0
        )
      if (type === "report")
        return (
          (await tx.baoCao.count({
            where: { idBaoCao: parts[0]!, idNguoiMua: userId },
          })) > 0
        )
      if (type === "dispute")
        return (
          (await tx.tranhChap.count({
            where: {
              idDonHang: parts[0]!,
              idCuaHang: parts[1]!,
              hoanHang: { donHangRieng: { donHang: own } },
            },
          })) > 0
        )
      return false
    }
    const parts = ids(id, single)
    if (!parts) return false
    if (kind === "wallet")
      return (
        (await tx.giaoDichVi.count({
          where: { idGiaoDich: parts[0]!, idNguoiDung: userId },
        })) > 0
      )
    const publicStore = { trangThai: "HoatDong", trangThaiXacMinh: "DaXacMinh" }
    if (kind === "product")
      return (
        (await tx.sanPham.count({
          where: {
            idSanPham: parts[0]!,
            trangThai: "Hien",
            moderationStatus: { not: "TuChoi" },
            deletedAt: null,
            cuaHang: publicStore,
          },
        })) > 0
      )
    return (
      (await tx.cuaHang.count({
        where: { idCuaHang: parts[0]!, ...publicStore },
      })) > 0
    )
  }
}
