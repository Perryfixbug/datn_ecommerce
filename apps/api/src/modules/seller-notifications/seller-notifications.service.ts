import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import type { z } from "zod"
import type {
  SellerNotificationsGetSellerNotificationResponse,
  SellerNotificationsListSellerNotificationsQueryParams,
  SellerNotificationsListSellerNotificationsResponse,
  SellerNotificationsMarkAllSellerNotificationsReadResponse,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { Prisma } from "../../../generated/prisma/client.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { findOwnedStore } from "../seller-account/seller-store-access.js"
import type { NotificationTargetKind } from "../shop-notifications/notification-writer.service.js"

export type SellerNotificationQuery = z.infer<
  typeof SellerNotificationsListSellerNotificationsQueryParams
>
type Page = z.infer<typeof SellerNotificationsListSellerNotificationsResponse>
type Detail = z.infer<typeof SellerNotificationsGetSellerNotificationResponse>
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
const pair = new RegExp(`^(${ID}):(${ID})$`)
const triple = new RegExp(`^(${ID}):(${ID}):(${ID})$`)
const single = new RegExp(`^(${ID})$`)

const select = {
  idThongBao: true,
  loai: true,
  tieuDe: true,
  noiDung: true,
  daDoc: true,
  thoiGianGui: true,
  doiTuongLienQuan: true,
  loaiDoiTuong: true,
  idCuaHang: true,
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
    storeId: row.idCuaHang?.toString() ?? null,
  }
}

// Tách các thành phần bigint của ID đích; trả null khi sai định dạng hoặc vượt miền.
function ids(value: string, pattern: RegExp): bigint[] | null {
  const match = pattern.exec(value)
  if (!match) return null
  const parts = match.slice(1).map((part) => BigInt(part))
  return parts.some((part) => part > MAX_ID) ? null : parts
}

function bigintId(value: string, label: string) {
  const id = BigInt(value)
  if (id > MAX_ID)
    throw new BadRequestException({
      code: "VALIDATION_ERROR",
      message: `${label} không hợp lệ`,
    })
  return id
}

@Injectable()
export class SellerNotificationsService {
  constructor(private readonly db: PrismaService) {}

  async list(seller: bigint, query: SellerNotificationQuery): Promise<Page> {
    let cursor: { at: Date; id: bigint } | null = null
    if (query.cursor) {
      const [at, rawId] = query.cursor.split("|")
      cursor = { at: new Date(at!), id: bigintId(rawId!, "cursor") }
      if (Number.isNaN(cursor.at.getTime()))
        throw new BadRequestException({
          code: "VALIDATION_ERROR",
          message: "Cursor không hợp lệ",
        })
    }
    const store =
      query.storeId !== undefined
        ? bigintId(query.storeId, "storeId")
        : undefined
    const where: Prisma.ThongBaoWhereInput = {
      idNguoiDung: seller,
      idCuaHang: store,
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
        // Lọc theo gian hàng chỉ cho gian hàng người bán sở hữu (R-07).
        if (store !== undefined) await findOwnedStore(tx, store, seller)
        const [rows, unreadCount] = await Promise.all([
          tx.thongBao.findMany({
            where,
            orderBy: [{ thoiGianGui: "desc" }, { idThongBao: "desc" }],
            take: query.limit + 1,
            select,
          }),
          tx.thongBao.count({ where: { idNguoiDung: seller, daDoc: false } }),
        ])
        const last = rows.length > query.limit ? rows[query.limit - 1] : null
        return {
          items: rows.slice(0, query.limit).map(item),
          nextCursor: last
            ? `${last.thoiGianGui.toISOString()}|${last.idThongBao}`
            : null,
          unreadCount,
        }
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
    )
  }

  // R-06: GET chỉ đọc, không đổi trạng thái đã đọc.
  async detail(seller: bigint, rawId: string): Promise<Detail> {
    const id = bigintId(rawId, "ID thông báo")
    return this.db.$transaction(async (tx) => {
      const row = await this.find(tx, seller, id)
      return this.withTarget(tx, seller, row)
    })
  }

  async markRead(seller: bigint, rawId: string): Promise<Detail> {
    const id = bigintId(rawId, "ID thông báo")
    return this.db.$transaction(async (tx) => {
      await tx.thongBao.updateMany({
        where: { idThongBao: id, idNguoiDung: seller, daDoc: false },
        data: { daDoc: true },
      })
      const row = await this.find(tx, seller, id)
      return this.withTarget(tx, seller, row)
    })
  }

  // Chỉ đánh dấu thông báo có sentAt không muộn hơn lúc bắt đầu xử lý (S-040).
  async markAll(
    seller: bigint
  ): Promise<
    z.infer<typeof SellerNotificationsMarkAllSellerNotificationsReadResponse>
  > {
    const startedAt = new Date()
    const result = await this.db.thongBao.updateMany({
      where: {
        idNguoiDung: seller,
        daDoc: false,
        thoiGianGui: { lte: startedAt },
      },
      data: { daDoc: true },
    })
    return { updatedCount: result.count }
  }

  private async find(tx: Tx, seller: bigint, id: bigint) {
    const row = await tx.thongBao.findFirst({
      where: { idThongBao: id, idNguoiDung: seller },
      select,
    })
    if (!row)
      throw new NotFoundException({
        code: "NOT_FOUND",
        message: "Không tìm thấy thông báo",
      })
    return row
  }

  private async withTarget(tx: Tx, seller: bigint, row: Row): Promise<Detail> {
    const kind = row.loaiDoiTuong as NotificationTargetKind | null
    const id = row.doiTuongLienQuan
    const visible =
      kind && id && KINDS.includes(kind)
        ? await this.canView(tx, seller, kind, id)
        : false
    // Kênh người bán điều hướng bằng ID nên không cần mã công khai/tên slug.
    return {
      ...item(row),
      target: visible ? { kind: kind!, id: id!, code: null, name: null } : null,
    }
  }

  // Xác minh độc lập người bán còn sở hữu gian hàng/đối tượng đích trước khi trả điều hướng (R-06).
  private async canView(
    tx: Tx,
    seller: bigint,
    kind: NotificationTargetKind,
    id: string
  ): Promise<boolean> {
    const own = { idNguoiBan: seller }
    if (kind === "order" || kind === "return") {
      const parts = ids(id, pair)
      if (!parts) return false
      const [idDonHang, idCuaHang] = parts as [bigint, bigint]
      return kind === "order"
        ? (await tx.donHangRieng.count({
            where: { idDonHang, idCuaHang, cuaHang: own },
          })) > 0
        : (await tx.hoanHang.count({
            where: { idDonHang, idCuaHang, donHangRieng: { cuaHang: own } },
          })) > 0
    }
    if (kind === "conversation") {
      const parts = ids(id, pair)
      if (!parts) return false
      return (
        (await tx.cuocTroChuyen.count({
          where: { idNguoiMua: parts[0]!, idCuaHang: parts[1]!, cuaHang: own },
        })) > 0
      )
    }
    if (kind === "review") {
      // product:<orderId>:<storeId>:<variantId> (R-25) hoặc store:<orderId>:<storeId>.
      if (id.startsWith("product:")) {
        const parts = ids(id.slice("product:".length), triple)
        return (
          !!parts &&
          (await tx.danhGia.count({
            where: {
              idDonHang: parts[0]!,
              idCuaHang: parts[1]!,
              idBienThe: parts[2]!,
              chiTietDonHang: { donHangRieng: { cuaHang: own } },
            },
          })) > 0
        )
      }
      if (id.startsWith("store:")) {
        const parts = ids(id.slice("store:".length), pair)
        return (
          !!parts &&
          (await tx.danhGiaCuaHang.count({
            where: {
              idDonHang: parts[0]!,
              idCuaHang: parts[1]!,
              donHangRieng: { cuaHang: own },
            },
          })) > 0
        )
      }
      return false
    }
    if (kind === "case") {
      // Người bán chỉ tham gia tranh chấp hoàn hàng của gian hàng mình.
      if (!id.startsWith("dispute:")) return false
      const parts = ids(id.slice("dispute:".length), pair)
      return (
        !!parts &&
        (await tx.tranhChap.count({
          where: {
            idDonHang: parts[0]!,
            idCuaHang: parts[1]!,
            hoanHang: { donHangRieng: { cuaHang: own } },
          },
        })) > 0
      )
    }
    const parts = ids(id, single)
    if (!parts) return false
    if (kind === "wallet")
      return (
        (await tx.giaoDichVi.count({
          where: { idGiaoDich: parts[0]!, idNguoiDung: seller },
        })) > 0
      )
    if (kind === "product")
      return (
        (await tx.sanPham.count({
          where: { idSanPham: parts[0]!, deletedAt: null, cuaHang: own },
        })) > 0
      )
    return (
      (await tx.cuaHang.count({
        where: { idCuaHang: parts[0]!, idNguoiBan: seller },
      })) > 0
    )
  }
}
