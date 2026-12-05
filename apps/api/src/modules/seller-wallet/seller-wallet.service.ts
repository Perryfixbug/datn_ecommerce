import { BadRequestException, Injectable } from "@nestjs/common"
import type { z } from "zod"
import type {
  SellerWalletGetSummaryResponse,
  SellerWalletListTransactionsQueryParams,
  SellerWalletListTransactionsResponse,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import type { Prisma } from "../../../generated/prisma/client.js"
import { storeId as parseId } from "../../common/store-id.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { findOwnedStore } from "../seller-account/seller-store-access.js"
import {
  decodeCursor,
  encodeCursor,
  iso,
  vietnamDayStart,
  vnd,
} from "../shop-orders/order-values.js"
import {
  WalletFundsService,
  payoutInfo,
} from "../shop-wallet/wallet-funds.service.js"
import { heldFunds } from "./seller-funds.js"

export type SellerTransactionQuery = z.infer<
  typeof SellerWalletListTransactionsQueryParams
>
type Summary = z.infer<typeof SellerWalletGetSummaryResponse>
type TransactionList = z.infer<typeof SellerWalletListTransactionsResponse>
type TransactionItem = TransactionList["items"][number]

const DEFAULT_LIMIT = 20
const DAY_MS = 86_400_000
// Ví người bán: giải ngân đã trừ phí sàn (R-22) và rút tiền về ngân hàng.
const SELLER_TYPES = ["NhanTien", "Rut"] as const

function invalid(message: string): never {
  throw new BadRequestException({ code: "VALIDATION_ERROR", message })
}

const transactionInclude = {
  donHangRieng: {
    select: { maDonHangRieng: true, cuaHang: { select: { tenShop: true } } },
  },
} satisfies Prisma.GiaoDichViInclude

type TransactionRow = Prisma.GiaoDichViGetPayload<{
  include: typeof transactionInclude
}>

function item(row: TransactionRow): TransactionItem {
  const amount = vnd(row.soTien)
  const payout = row.loai === "Rut"
  return {
    transactionId: row.idGiaoDich.toString(),
    code: row.maGiaoDich,
    type: row.loai as TransactionItem["type"],
    amount: (payout ? -amount : amount).toString(),
    status: row.trangThai as TransactionItem["status"],
    createdAt: row.thoiGian.toISOString(),
    completedAt: iso(row.thoiGianHoanTat),
    storeId: row.idCuaHang?.toString() ?? null,
    storeName: row.donHangRieng?.cuaHang.tenShop ?? null,
    orderId: row.idDonHang?.toString() ?? null,
    storeOrderCode: row.donHangRieng?.maDonHangRieng ?? null,
    note: row.ghiChu,
    payout: payout ? payoutInfo(row) : null,
  }
}

/** Số dư, tiền tạm giữ và lịch sử Ví Anhà người bán (S-064, R-09, R-22). */
@Injectable()
export class SellerWalletService {
  constructor(
    private readonly db: PrismaService,
    private readonly funds: WalletFundsService
  ) {}

  async summary(seller: bigint): Promise<Summary> {
    const [wallet, held, pin] = await Promise.all([
      this.db.viDienTu.findUnique({
        where: { idNguoiDung: seller },
        select: { soDu: true, trangThai: true },
      }),
      heldFunds(this.db, { cuaHang: { idNguoiBan: seller } }),
      this.funds.pinState(seller),
    ])
    return {
      available: wallet ? vnd(wallet.soDu).toString() : "0",
      held: held.amount.toString(),
      status: (wallet?.trangThai ?? "HoatDong") as Summary["status"],
      ...pin,
    }
  }

  async transactions(
    seller: bigint,
    query: SellerTransactionQuery
  ): Promise<TransactionList> {
    const from = query.from ? vietnamDayStart(query.from) : undefined
    const to = query.to ? vietnamDayStart(query.to) : undefined
    if (from === null || to === null) invalid("Ngày không hợp lệ")
    if (from && to && from > to) invalid("from phải trước hoặc bằng to")
    const cursor = query.cursor ? decodeCursor(query.cursor, 2) : undefined
    if (cursor === null) invalid("cursor không hợp lệ")
    const store = query.storeId ? parseId(query.storeId) : undefined
    if (store !== undefined) await findOwnedStore(this.db, store, seller)
    const limit = query.limit ?? DEFAULT_LIMIT

    const time: Prisma.DateTimeFilter = {}
    if (from) time.gte = from
    if (to) time.lt = new Date(to.getTime() + DAY_MS)
    const where: Prisma.GiaoDichViWhereInput = {
      idNguoiDung: seller,
      loai: query.type ?? { in: [...SELLER_TYPES] },
      idCuaHang: store,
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
