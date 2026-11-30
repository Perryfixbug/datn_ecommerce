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
import { complaintCaseCodes } from "../../common/public-code.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import type { NotificationTargetKind } from "./notification-writer.service.js"

export type NotificationQuery = z.infer<
  typeof ShopNotificationsListNotificationsQueryParams
>
type Page = z.infer<typeof ShopNotificationsListNotificationsResponse>
type Detail = z.infer<typeof ShopNotificationsGetNotificationResponse>
type Tx = Prisma.TransactionClient
type ResolvedTarget = { code: string | null; name: string | null }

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
    const resolved =
      kind && id && KINDS.includes(kind)
        ? await this.resolve(tx, userId, kind, id)
        : null
    return {
      ...item(row),
      target: resolved ? { kind: kind!, id: id!, ...resolved } : null,
    }
  }

  /**
   * Xác minh độc lập quyền xem đối tượng đích trước khi trả điều hướng (R-06) và
   * lấy mã công khai/tên để client dựng URL trình duyệt; null khi không còn quyền.
   * Mỗi đích chỉ tốn một truy vấn (khiếu nại thêm một truy vấn đánh số).
   */
  private async resolve(
    tx: Tx,
    userId: bigint,
    kind: NotificationTargetKind,
    id: string
  ): Promise<ResolvedTarget | null> {
    const own = { idNguoiMua: userId }
    if (kind === "order" || kind === "return") {
      const parts = ids(id, pair)
      if (!parts) return null
      const [idDonHang, idCuaHang] = parts as [bigint, bigint]
      // Đích order và return đều dẫn tới trang đơn shop nên dùng mã đơn shop.
      if (kind === "order") {
        const row = await tx.donHangRieng.findFirst({
          where: { idDonHang, idCuaHang, donHang: own },
          select: { maDonHangRieng: true },
        })
        return row ? { code: row.maDonHangRieng, name: null } : null
      }
      const row = await tx.hoanHang.findFirst({
        where: { idDonHang, idCuaHang, donHangRieng: { donHang: own } },
        select: { donHangRieng: { select: { maDonHangRieng: true } } },
      })
      return row ? { code: row.donHangRieng.maDonHangRieng, name: null } : null
    }
    if (kind === "conversation") {
      const parts = ids(id, pair)
      if (!parts || parts[0] !== userId) return null
      const row = await tx.cuocTroChuyen.findFirst({
        where: { idNguoiMua: userId, idCuaHang: parts[1]! },
        select: { cuaHang: { select: { maShop: true, tenShop: true } } },
      })
      return row
        ? { code: row.cuaHang.maShop, name: row.cuaHang.tenShop }
        : null
    }
    if (kind === "review") {
      // product:<orderId>:<storeId>:<variantId> (R-25).
      const product = ids(id.replace(/^product:/, ""), /^(\d+):(\d+):(\d+)$/)
      if (id.startsWith("product:") && product) {
        const row = await tx.danhGia.findFirst({
          where: {
            idDonHang: product[0]!,
            idCuaHang: product[1]!,
            idBienThe: product[2]!,
            chiTietDonHang: { donHangRieng: { donHang: own } },
          },
          select: {
            chiTietDonHang: {
              select: { donHangRieng: { select: { maDonHangRieng: true } } },
            },
          },
        })
        return row
          ? {
              code: row.chiTietDonHang.donHangRieng.maDonHangRieng,
              name: null,
            }
          : null
      }
      const store = ids(id.replace(/^store:/, ""), pair)
      if (id.startsWith("store:") && store) {
        const row = await tx.danhGiaCuaHang.findFirst({
          where: {
            idDonHang: store[0]!,
            idCuaHang: store[1]!,
            donHangRieng: { donHang: own },
          },
          select: { donHangRieng: { select: { maDonHangRieng: true } } },
        })
        return row
          ? { code: row.donHangRieng.maDonHangRieng, name: null }
          : null
      }
      return null
    }
    if (kind === "case") {
      const [type, ...rest] = id.split(":")
      const parts = ids(rest.join(":"), type === "dispute" ? pair : single)
      if (!parts) return null
      if (type === "complaint") {
        const row = await tx.khieuNai.findFirst({
          where: { idKhieuNai: parts[0]!, idNguoiGui: userId },
          select: {
            idKhieuNai: true,
            idNguoiGui: true,
            idDonHang: true,
            idCuaHang: true,
            thoiGianGui: true,
            donHang: { select: { maDonHang: true } },
            donHangRieng: { select: { maDonHangRieng: true } },
          },
        })
        if (!row) return null
        const orderCode =
          row.idCuaHang !== null
            ? (row.donHangRieng?.maDonHangRieng ?? null)
            : (row.donHang?.maDonHang ?? null)
        const codes = await complaintCaseCodes(tx, [{ ...row, orderCode }])
        return { code: codes.get(row.idKhieuNai) ?? null, name: null }
      }
      if (type === "report") {
        const row = await tx.baoCao.findFirst({
          where: { idBaoCao: parts[0]!, idNguoiMua: userId },
          select: { maBaoCao: true },
        })
        return row ? { code: row.maBaoCao, name: null } : null
      }
      if (type === "dispute") {
        const row = await tx.tranhChap.findFirst({
          where: {
            idDonHang: parts[0]!,
            idCuaHang: parts[1]!,
            hoanHang: { donHangRieng: { donHang: own } },
          },
          select: { maTranhChap: true },
        })
        return row ? { code: row.maTranhChap, name: null } : null
      }
      return null
    }
    const parts = ids(id, single)
    if (!parts) return null
    if (kind === "wallet")
      return (await tx.giaoDichVi.count({
        where: { idGiaoDich: parts[0]!, idNguoiDung: userId },
      })) > 0
        ? { code: null, name: null }
        : null
    const publicStore = { trangThai: "HoatDong", trangThaiXacMinh: "DaXacMinh" }
    if (kind === "product") {
      const row = await tx.sanPham.findFirst({
        where: {
          idSanPham: parts[0]!,
          trangThai: "Hien",
          moderationStatus: { not: "TuChoi" },
          deletedAt: null,
          cuaHang: publicStore,
        },
        select: { maSanPham: true, tenSanPham: true },
      })
      return row ? { code: row.maSanPham, name: row.tenSanPham } : null
    }
    const row = await tx.cuaHang.findFirst({
      where: { idCuaHang: parts[0]!, ...publicStore },
      select: { maShop: true, tenShop: true },
    })
    return row ? { code: row.maShop, name: row.tenShop } : null
  }
}
