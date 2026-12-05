import { BadRequestException, Injectable } from "@nestjs/common"
import type { z } from "zod"
import type {
  BuyerWalletListTransactionsQueryParams,
  BuyerWalletListTransactionsResponse,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import type { Prisma } from "../../../generated/prisma/client.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import {
  decodeCursor,
  encodeCursor,
  iso,
  vietnamDayStart,
  vnd,
} from "../shop-orders/order-values.js"
import { WalletFundsService, payoutInfo } from "./wallet-funds.service.js"
import { WalletTopUpService } from "./wallet-top-up.service.js"

export type WalletTransactionQuery = z.infer<
  typeof BuyerWalletListTransactionsQueryParams
>
type TransactionItem = z.infer<
  typeof BuyerWalletListTransactionsResponse
>["items"][number]

const DEFAULT_LIMIT = 20
const DAY_MS = 86_400_000
const BUYER_TYPES = ["Nap", "Rut", "ThanhToan", "HoanTien"] as const
// Loại ghi nợ hiển thị số tiền âm.
const DEBIT_TYPES = new Set(["ThanhToan", "Rut"])

function invalid(message: string): never {
  throw new BadRequestException({ code: "VALIDATION_ERROR", message })
}

const transactionInclude = {
  donHang: { select: { maDonHang: true } },
  donHangRieng: {
    select: { maDonHangRieng: true, cuaHang: { select: { tenShop: true } } },
  },
} satisfies Prisma.GiaoDichViInclude

type TransactionRow = Prisma.GiaoDichViGetPayload<{
  include: typeof transactionInclude
}>

function item(row: TransactionRow): TransactionItem {
  const amount = vnd(row.soTien)
  const store = row.loai === "HoanTien" ? row.donHangRieng : null
  return {
    transactionId: row.idGiaoDich.toString(),
    code: row.maGiaoDich,
    type: row.loai as TransactionItem["type"],
    amount: (DEBIT_TYPES.has(row.loai) ? -amount : amount).toString(),
    status: row.trangThai as TransactionItem["status"],
    createdAt: row.thoiGian.toISOString(),
    completedAt: iso(row.thoiGianHoanTat),
    orderId: row.idDonHang?.toString() ?? null,
    orderCode: row.donHang?.maDonHang ?? null,
    storeId: store ? (row.idCuaHang?.toString() ?? null) : null,
    storeName: store?.cuaHang.tenShop ?? null,
    storeOrderCode: store?.maDonHangRieng ?? null,
    note: row.ghiChu,
    payout: row.loai === "Rut" ? payoutInfo(row) : null,
  }
}

/** Số dư và lịch sử Ví Anhà người mua (C-060, R-09, R-15, R-22). */
@Injectable()
export class ShopWalletService {
  constructor(
    private readonly db: PrismaService,
    private readonly funds: WalletFundsService,
    private readonly topUps: WalletTopUpService
  ) {}

  async summary(buyerId: bigint) {
    const [wallet, pin] = await Promise.all([
      this.db.viDienTu.findUnique({
        where: { idNguoiDung: buyerId },
        select: { soDu: true, trangThai: true },
      }),
      this.funds.pinState(buyerId),
    ])
    return {
      available: wallet ? vnd(wallet.soDu).toString() : "0",
      status: (wallet?.trangThai ?? "HoatDong") as "HoatDong" | "BiKhoa",
      ...pin,
    }
  }

  async transactions(buyerId: bigint, query: WalletTransactionQuery) {
    await this.topUps.expireStale(buyerId)
    const from = query.from ? vietnamDayStart(query.from) : undefined
    const to = query.to ? vietnamDayStart(query.to) : undefined
    if (from === null || to === null) invalid("Ngày không hợp lệ")
    if (from && to && from > to) invalid("from phải trước hoặc bằng to")
    const cursor = query.cursor ? decodeCursor(query.cursor, 2) : undefined
    if (cursor === null) invalid("cursor không hợp lệ")
    const limit = query.limit ?? DEFAULT_LIMIT

    const time: Prisma.DateTimeFilter = {}
    if (from) time.gte = from
    if (to) time.lt = new Date(to.getTime() + DAY_MS)
    const where: Prisma.GiaoDichViWhereInput = {
      idNguoiDung: buyerId,
      loai: query.type ?? { in: [...BUYER_TYPES] },
      thoiGian: time,
    }
    let page = where
    if (cursor) {
      const at = new Date(Number(cursor[0]))
      const id = BigInt(cursor[1]!)
      page = {
        AND: [
          where,
          {
            OR: [
              { thoiGian: { lt: at } },
              { thoiGian: at, idGiaoDich: { lt: id } },
            ],
          },
        ],
      }
    }
    const [rows, total] = await Promise.all([
      this.db.giaoDichVi.findMany({
        where: page,
        include: transactionInclude,
        orderBy: [{ thoiGian: "desc" }, { idGiaoDich: "desc" }],
        take: limit + 1,
      }),
      this.db.giaoDichVi.count({ where }),
    ])
    const items = rows.slice(0, limit)
    const last = items[items.length - 1]
    return {
      nextCursor:
        rows.length > limit && last
          ? encodeCursor([last.thoiGian.getTime(), last.idGiaoDich])
          : null,
      total,
      items: items.map(item),
    }
  }
}
