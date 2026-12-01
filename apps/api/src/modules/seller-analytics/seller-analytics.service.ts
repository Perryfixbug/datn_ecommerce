import { Injectable } from "@nestjs/common"
import type { z } from "zod"
import type {
  SellerAnalyticsGetFinanceResponse,
  SellerAnalyticsGetGrowthResponse,
  SellerAnalyticsGetOperationsResponse,
  SellerAnalyticsGetOverviewResponse,
  SellerAnalyticsGetTopProductsResponse,
  SellerMarketingAnalyticsGetMarketingResponse,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { Prisma } from "../../../generated/prisma/client.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import {
  findOwnedStore,
  type OwnedStore,
} from "../seller-account/seller-store-access.js"
import { vnd } from "../shop-orders/order-values.js"
import {
  COD_COLLECTED,
  heldFunds,
  lineNet,
  linesNet,
} from "../seller-wallet/seller-funds.js"
import {
  periodRange,
  resolvePeriod,
  vietnamDate,
  vietnamDays,
  type Period,
  type PeriodQuery,
} from "./analytics-period.js"
import { writeWorkbook, type Sheet } from "./xlsx-writer.js"

type Overview = z.infer<typeof SellerAnalyticsGetOverviewResponse>
type Finance = z.infer<typeof SellerAnalyticsGetFinanceResponse>
type FinanceMetrics = Finance["current"]
type Operations = z.infer<typeof SellerAnalyticsGetOperationsResponse>
type OperationsMetrics = Operations["current"]
type Growth = z.infer<typeof SellerAnalyticsGetGrowthResponse>
type TopProducts = z.infer<typeof SellerAnalyticsGetTopProductsResponse>
type Marketing = z.infer<typeof SellerMarketingAnalyticsGetMarketingResponse>
type Tx = Prisma.TransactionClient

const ORDER_STATUSES = [
  "ChoXacNhan",
  "DangChuanBi",
  "DangGiao",
  "DaGiao",
  "DaNhan",
  "DaHuy",
  "DangHoanHang",
  "DaHoanTien",
] as const
type OrderStatus = (typeof ORDER_STATUSES)[number]
// Đơn shop đã tới Đã giao (S-047).
const DELIVERED = ["DaGiao", "DaNhan", "DangHoanHang", "DaHoanTien"]
const TOP_LIMIT = 5
const VOUCHER_ITEMS_LIMIT = 50

const placedSelect = {
  idVoucher: true,
  trangThaiDon: true,
  donHang: { select: { thoiGianDat: true } },
  hoanHang: { select: { idDonHang: true } },
} satisfies Prisma.DonHangRiengSelect
type PlacedRow = Prisma.DonHangRiengGetPayload<{ select: typeof placedSelect }>

const lineSelect = {
  soLuong: true,
  donGia: true,
  giamGiaPhanBo: true,
  tenSanPham: true,
  bienThe: {
    select: {
      idSanPham: true,
      sanPham: {
        select: { tenSanPham: true, anh: true, details: true, deletedAt: true },
      },
    },
  },
} satisfies Prisma.ChiTietDonHangSelect

const paidSelect = {
  thoiGianGiao: true,
  donHang: { select: { phuongThuc: true, thoiGianThanhCong: true } },
  danhSachChiTietDonHang: { select: lineSelect },
} satisfies Prisma.DonHangRiengSelect
type PaidRow = Prisma.DonHangRiengGetPayload<{ select: typeof paidSelect }>

type Money = { amount: bigint; at: Date }

function within(at: Date, from: Date, to: Date) {
  return at >= from && at < to
}

function ratio(part: number, whole: number) {
  return whole === 0 ? null : part / whole
}

/** Thời điểm đơn shop được tính là đã thanh toán: COD từ DaGiao, còn lại khi DonHang ThanhCong. */
function paidAt(row: PaidRow) {
  return row.donHang.phuongThuc === "COD"
    ? row.thoiGianGiao!
    : row.donHang.thoiGianThanhCong!
}

function imageOf(product: { anh: string | null; details: unknown }) {
  const details = (product.details ?? {}) as { imageUrls?: unknown }
  const first = Array.isArray(details.imageUrls)
    ? details.imageUrls.find((url) => typeof url === "string")
    : undefined
  return (first as string | undefined) ?? product.anh ?? null
}

function operationsMetrics(rows: PlacedRow[]): OperationsMetrics {
  const total = rows.length
  const delivered = rows.filter((row) => DELIVERED.includes(row.trangThaiDon))
  const cancelled = rows.filter((row) => row.trangThaiDon === "DaHuy").length
  const returned = delivered.filter((row) => row.hoanHang !== null).length
  return {
    totalOrders: total,
    deliveredOrders: delivered.length,
    cancelledOrders: cancelled,
    returnRequestedOrders: returned,
    deliveredRate: ratio(delivered.length, total),
    cancelRate: ratio(cancelled, total),
    returnRate: ratio(returned, delivered.length),
  }
}

/** Sự kiện doanh thu gộp: + tiền hàng ròng khi đơn được tính đã thanh toán, − hoàn tiền. */
function revenueEvents(paid: PaidRow[], refunds: Money[]): Money[] {
  return [
    ...paid.map((row) => ({
      amount: linesNet(row.danhSachChiTietDonHang),
      at: paidAt(row),
    })),
    ...refunds.map((row) => ({ amount: -row.amount, at: row.at })),
  ]
}

function sum(events: Money[], from: Date, to: Date) {
  return events
    .filter((event) => within(event.at, from, to))
    .reduce((total, event) => total + event.amount, 0n)
}

/**
 * Thống kê người bán S-045–S-051, S-062 theo công thức Admin A-036–A-041 nhưng giới hạn
 * ở đơn shop của một cửa hàng (R-11, R-18, R-22). Chỉ đọc; mọi truy vấn của một request
 * chạy trong cùng snapshot RepeatableRead.
 */
@Injectable()
export class SellerAnalyticsService {
  constructor(private readonly db: PrismaService) {}

  overview(
    store: bigint,
    seller: bigint,
    query: PeriodQuery,
    now = new Date()
  ) {
    return this.run(store, seller, query, now, (tx, period) =>
      this.overviewOf(tx, store, period, now)
    )
  }

  finance(store: bigint, seller: bigint, query: PeriodQuery, now = new Date()) {
    return this.run(store, seller, query, now, (tx, period) =>
      this.financeOf(tx, store, period, now)
    )
  }

  operations(
    store: bigint,
    seller: bigint,
    query: PeriodQuery,
    now = new Date()
  ) {
    return this.run(store, seller, query, now, (tx, period) =>
      this.operationsOf(tx, store, period)
    )
  }

  growth(store: bigint, seller: bigint, query: PeriodQuery, now = new Date()) {
    return this.run(store, seller, query, now, (tx, period) =>
      this.growthOf(tx, store, period)
    )
  }

  topProducts(
    store: bigint,
    seller: bigint,
    query: PeriodQuery,
    now = new Date()
  ) {
    return this.run(store, seller, query, now, (tx, period) =>
      this.topProductsOf(tx, store, period)
    )
  }

  marketing(
    store: bigint,
    seller: bigint,
    query: PeriodQuery,
    now = new Date()
  ) {
    return this.run(store, seller, query, now, (tx, period) =>
      this.marketingOf(tx, store, period)
    )
  }

  /** S-051: tệp .xlsx năm sheet, số liệu trùng các endpoint JSON cùng query. */
  exportWorkbook(
    store: bigint,
    seller: bigint,
    query: PeriodQuery,
    now = new Date()
  ) {
    return this.run(store, seller, query, now, async (tx, period, shop) => {
      const overview = await this.overviewOf(tx, store, period, now)
      const finance = await this.financeOf(tx, store, period, now)
      const operations = await this.operationsOf(tx, store, period)
      const growth = await this.growthOf(tx, store, period)
      const top = await this.topProductsOf(tx, store, period)
      const day = (at: Date) => vietnamDate(at).replace(/-/g, "")
      return {
        filename: `bao-cao-${store}-${day(period.from)}-${day(new Date(period.to.getTime() - 1000))}.xlsx`,
        content: writeWorkbook(
          workbookSheets(shop, overview, finance, operations, growth, top)
        ),
      }
    })
  }

  private async run<T>(
    store: bigint,
    seller: bigint,
    query: PeriodQuery,
    now: Date,
    work: (tx: Tx, period: Period, shop: OwnedStore) => Promise<T>
  ) {
    const period = resolvePeriod(query, now)
    return this.db.$transaction(
      async (tx) => {
        const shop = await findOwnedStore(tx, store, seller)
        return work(tx, period, shop)
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
    )
  }

  /** Đơn shop đặt trong [from, to) theo DonHang.thoiGianDat. */
  private placed(tx: Tx, store: bigint, from: Date, to: Date) {
    return tx.donHangRieng.findMany({
      where: {
        idCuaHang: store,
        donHang: { thoiGianDat: { gte: from, lt: to } },
      },
      select: placedSelect,
    })
  }

  /** Đơn shop không DaHuy được tính là đã thanh toán trong [from, to) (A-041, R-22). */
  private paid(tx: Tx, store: bigint, from: Date, to: Date) {
    const range = { gte: from, lt: to }
    return tx.donHangRieng.findMany({
      where: {
        idCuaHang: store,
        trangThaiDon: { not: "DaHuy" },
        OR: [
          {
            donHang: {
              phuongThuc: { in: ["Vi", "QR"] },
              trangThai: "ThanhCong",
              thoiGianThanhCong: range,
            },
          },
          {
            donHang: { phuongThuc: "COD" },
            trangThaiDon: { in: COD_COLLECTED },
            thoiGianGiao: range,
          },
        ],
      },
      select: paidSelect,
    })
  }

  /**
   * Giao dịch thành công của cửa hàng hoàn tất trong [from, to). Hoàn tiền của đơn DaHuy
   * không trừ vì đơn đó không tính vào doanh thu (cách ghép hoàn tiền của A-041).
   */
  private async transactions(
    tx: Tx,
    store: bigint,
    type: "HoanTien" | "NhanTien",
    from: Date,
    to: Date
  ): Promise<Money[]> {
    const rows = await tx.giaoDichVi.findMany({
      where: {
        idCuaHang: store,
        loai: type,
        trangThai: "ThanhCong",
        thoiGianHoanTat: { gte: from, lt: to },
        ...(type === "HoanTien"
          ? { donHangRieng: { trangThaiDon: { not: "DaHuy" } } }
          : {}),
      },
      select: { soTien: true, thoiGianHoanTat: true },
    })
    return rows.map((row) => ({
      amount: vnd(row.soTien),
      at: row.thoiGianHoanTat!,
    }))
  }

  private async overviewOf(
    tx: Tx,
    store: bigint,
    period: Period,
    now: Date
  ): Promise<Overview> {
    const rows = await this.placed(tx, store, period.previousFrom, period.to)
    const current = rows.filter((row) =>
      within(row.donHang.thoiGianDat, period.from, period.to)
    )
    const byStatus = Object.fromEntries(
      ORDER_STATUSES.map((status) => [status, 0])
    ) as Record<OrderStatus, number>
    for (const row of current)
      if (row.trangThaiDon in byStatus)
        byStatus[row.trangThaiDon as OrderStatus]++
    const [pending, preparing, returns, reviews, storeReviews, unread] =
      await Promise.all([
        // Shop không thấy đơn QR chưa thanh toán (R-20).
        tx.donHangRieng.count({
          where: {
            idCuaHang: store,
            trangThaiDon: "ChoXacNhan",
            OR: [
              { donHang: { phuongThuc: { not: "QR" } } },
              { donHang: { trangThai: "ThanhCong" } },
            ],
          },
        }),
        tx.donHangRieng.count({
          where: { idCuaHang: store, trangThaiDon: "DangChuanBi" },
        }),
        tx.hoanHang.count({
          where: {
            idCuaHang: store,
            trangThai: { in: ["ChoNguoiBan", "DangGuiTra"] },
          },
        }),
        tx.danhGia.count({ where: { idCuaHang: store, phanHoiShop: null } }),
        tx.danhGiaCuaHang.count({
          where: { idCuaHang: store, phanHoiShop: null },
        }),
        tx.tinNhan.findMany({
          where: { idCuaHang: store, benGui: "NguoiMua", daDoc: false },
          select: { idNguoiMua: true },
          distinct: ["idNguoiMua"],
        }),
      ])
    return {
      ...periodRange(period),
      totalOrders: current.length,
      previousTotalOrders: rows.length - current.length,
      byStatus,
      todo: {
        pendingConfirmation: pending,
        preparing,
        pendingReturns: returns,
        unansweredReviews: reviews + storeReviews,
        unreadConversations: new Set(unread.map((row) => row.idNguoiMua)).size,
        asOf: now.toISOString(),
      },
    }
  }

  private async financeOf(
    tx: Tx,
    store: bigint,
    period: Period,
    now: Date
  ): Promise<Finance> {
    const { previousFrom, from, to } = period
    const [paid, refunds, payouts, held] = await Promise.all([
      this.paid(tx, store, previousFrom, to),
      this.transactions(tx, store, "HoanTien", previousFrom, to),
      this.transactions(tx, store, "NhanTien", previousFrom, to),
      heldFunds(tx, { idCuaHang: store }),
    ])
    const events = revenueEvents(paid, refunds)
    const metrics = (start: Date, end: Date): FinanceMetrics => {
      const settled = payouts.filter((row) => within(row.at, start, end))
      return {
        grossRevenue: sum(events, start, end).toString(),
        netReceived: settled
          .reduce((total, row) => total + row.amount, 0n)
          .toString(),
        settledOrders: settled.length,
      }
    }
    return {
      ...periodRange(period),
      current: metrics(from, to),
      previous: metrics(previousFrom, from),
      held: {
        amount: held.amount.toString(),
        orderCount: held.orderCount,
        asOf: now.toISOString(),
      },
    }
  }

  private async operationsOf(
    tx: Tx,
    store: bigint,
    period: Period
  ): Promise<Operations> {
    const rows = await this.placed(tx, store, period.previousFrom, period.to)
    const inside = (start: Date, end: Date) =>
      rows.filter((row) => within(row.donHang.thoiGianDat, start, end))
    return {
      ...periodRange(period),
      current: operationsMetrics(inside(period.from, period.to)),
      previous: operationsMetrics(inside(period.previousFrom, period.from)),
    }
  }

  private async growthOf(
    tx: Tx,
    store: bigint,
    period: Period
  ): Promise<Growth> {
    const { previousFrom, from, to } = period
    const [placed, paid, refunds] = await Promise.all([
      this.placed(tx, store, previousFrom, to),
      this.paid(tx, store, previousFrom, to),
      this.transactions(tx, store, "HoanTien", previousFrom, to),
    ])
    const events = revenueEvents(paid, refunds)
    const days = new Map(
      vietnamDays(from, to).map((date) => [date, { revenue: 0n, orders: 0 }])
    )
    for (const event of events)
      if (within(event.at, from, to)) {
        const point = days.get(vietnamDate(event.at))
        if (point) point.revenue += event.amount
      }
    let previousOrders = 0
    for (const row of placed) {
      const at = row.donHang.thoiGianDat
      if (within(at, from, to)) {
        const point = days.get(vietnamDate(at))
        if (point) point.orders++
      } else previousOrders++
    }
    const points = [...days].map(([date, point]) => ({
      date,
      revenue: point.revenue.toString(),
      orders: point.orders,
    }))
    return {
      ...periodRange(period),
      points,
      totalRevenue: sum(events, from, to).toString(),
      totalOrders: points.reduce((total, point) => total + point.orders, 0),
      previousTotalRevenue: sum(events, previousFrom, from).toString(),
      previousTotalOrders: previousOrders,
    }
  }

  private async topProductsOf(
    tx: Tx,
    store: bigint,
    period: Period
  ): Promise<TopProducts> {
    const paid = await this.paid(tx, store, period.from, period.to)
    type Entry = {
      productId: bigint
      name: string
      imageUrl: string | null
      unitsSold: number
      revenue: bigint
      snapshotAt: Date
    }
    const products = new Map<bigint, Entry>()
    for (const row of paid) {
      const at = paidAt(row)
      for (const line of row.danhSachChiTietDonHang) {
        const product = line.bienThe.sanPham
        const id = line.bienThe.idSanPham
        const deleted = product.deletedAt !== null
        const entry = products.get(id) ?? {
          productId: id,
          name: deleted ? line.tenSanPham : product.tenSanPham,
          imageUrl: deleted ? null : imageOf(product),
          unitsSold: 0,
          revenue: 0n,
          snapshotAt: at,
        }
        // Sản phẩm đã xóa mềm dùng tên snapshot của dòng đơn gần nhất.
        if (deleted && at > entry.snapshotAt) {
          entry.name = line.tenSanPham
          entry.snapshotAt = at
        }
        entry.unitsSold += line.soLuong
        entry.revenue += lineNet(line)
        products.set(id, entry)
      }
    }
    const items = [...products.values()]
      .sort((a, b) =>
        a.revenue !== b.revenue
          ? a.revenue > b.revenue
            ? -1
            : 1
          : a.unitsSold !== b.unitsSold
            ? b.unitsSold - a.unitsSold
            : a.productId < b.productId
              ? -1
              : 1
      )
      .slice(0, TOP_LIMIT)
      .map((entry) => ({
        productId: entry.productId.toString(),
        name: entry.name,
        imageUrl: entry.imageUrl,
        unitsSold: entry.unitsSold,
        revenue: (entry.revenue < 0n ? 0n : entry.revenue).toString(),
      }))
    return { ...periodRange(period), items }
  }

  private async marketingOf(
    tx: Tx,
    store: bigint,
    period: Period
  ): Promise<Marketing> {
    const { previousFrom, from, to } = period
    const [rows, totalVideos] = await Promise.all([
      tx.donHangRieng.findMany({
        where: {
          idCuaHang: store,
          idVoucher: { not: null },
          trangThaiDon: { not: "DaHuy" },
          donHang: { thoiGianDat: { gte: previousFrom, lt: to } },
        },
        select: {
          idVoucher: true,
          donHang: { select: { thoiGianDat: true } },
          voucher: { select: { code: true, tenVoucher: true } },
          danhSachChiTietDonHang: {
            select: { soLuong: true, donGia: true, giamGiaPhanBo: true },
          },
        },
      }),
      tx.videoNgan.count({ where: { idCuaHang: store } }),
    ])
    type Totals = { usedOrders: number; discount: bigint; revenue: bigint }
    const add = (totals: Totals, row: (typeof rows)[number]) => {
      totals.usedOrders++
      for (const line of row.danhSachChiTietDonHang) {
        totals.discount += vnd(line.giamGiaPhanBo)
        totals.revenue += lineNet(line)
      }
    }
    const current: Totals = { usedOrders: 0, discount: 0n, revenue: 0n }
    const previous: Totals = { usedOrders: 0, discount: 0n, revenue: 0n }
    const byVoucher = new Map<
      bigint,
      Totals & { code: string | null; name: string }
    >()
    for (const row of rows) {
      if (!within(row.donHang.thoiGianDat, from, to)) {
        add(previous, row)
        continue
      }
      add(current, row)
      const id = row.idVoucher!
      const entry = byVoucher.get(id) ?? {
        usedOrders: 0,
        discount: 0n,
        revenue: 0n,
        code: row.voucher?.code ?? null,
        name: row.voucher?.tenVoucher ?? "",
      }
      add(entry, row)
      byVoucher.set(id, entry)
    }
    const view = (totals: Totals) => ({
      usedOrders: totals.usedOrders,
      discountTotal: totals.discount.toString(),
      revenue: totals.revenue.toString(),
    })
    const items = [...byVoucher]
      .sort(([idA, a], [idB, b]) =>
        a.usedOrders !== b.usedOrders
          ? b.usedOrders - a.usedOrders
          : idA < idB
            ? -1
            : 1
      )
      .slice(0, VOUCHER_ITEMS_LIMIT)
      .map(([id, entry]) => ({
        voucherId: id.toString(),
        code: entry.code,
        name: entry.name,
        ...view(entry),
      }))
    return {
      ...periodRange(period),
      vouchers: { ...view(current), items },
      previousVouchers: view(previous),
      shortVideos: { totalVideos },
    }
  }
}

function workbookSheets(
  shop: OwnedStore,
  overview: Overview,
  finance: Finance,
  operations: Operations,
  growth: Growth,
  top: TopProducts
): Sheet[] {
  const money = (value: string) => BigInt(value)
  return [
    {
      name: "Tổng quan",
      rows: [
        ["Chỉ số", "Giá trị"],
        ["Cửa hàng", shop.tenShop],
        ["Mã cửa hàng", shop.idCuaHang.toString()],
        ["Từ (UTC)", overview.from],
        ["Đến (UTC, không bao gồm)", overview.to],
        ["Kỳ trước từ (UTC)", overview.previousFrom],
        ["Kỳ trước đến (UTC)", overview.previousTo],
        ["Tổng đơn", overview.totalOrders],
        ["Tổng đơn kỳ trước", overview.previousTotalOrders],
        ...ORDER_STATUSES.map((status) => [
          `Đơn ${status}`,
          overview.byStatus[status],
        ]),
        ["Chờ xác nhận (hiện tại)", overview.todo.pendingConfirmation],
        ["Đang chuẩn bị (hiện tại)", overview.todo.preparing],
        ["Hoàn hàng chờ xử lý", overview.todo.pendingReturns],
        ["Đánh giá chưa phản hồi", overview.todo.unansweredReviews],
        ["Hội thoại chưa đọc", overview.todo.unreadConversations],
        ["Thời điểm snapshot (UTC)", overview.todo.asOf],
      ],
    },
    {
      name: "Tài chính",
      rows: [
        ["Chỉ số", "Kỳ này", "Kỳ trước"],
        [
          "Doanh thu gộp (VND)",
          money(finance.current.grossRevenue),
          money(finance.previous.grossRevenue),
        ],
        [
          "Thực nhận sau phí sàn (VND)",
          money(finance.current.netReceived),
          money(finance.previous.netReceived),
        ],
        [
          "Đơn đã giải ngân",
          finance.current.settledOrders,
          finance.previous.settledOrders,
        ],
        ["Tiền tạm giữ hiện tại (VND)", money(finance.held.amount), null],
        ["Số đơn tạm giữ", finance.held.orderCount, null],
      ],
    },
    {
      name: "Vận hành",
      rows: [
        ["Chỉ số", "Kỳ này", "Kỳ trước"],
        [
          "Tổng đơn",
          operations.current.totalOrders,
          operations.previous.totalOrders,
        ],
        [
          "Đơn đã giao",
          operations.current.deliveredOrders,
          operations.previous.deliveredOrders,
        ],
        [
          "Đơn đã hủy",
          operations.current.cancelledOrders,
          operations.previous.cancelledOrders,
        ],
        [
          "Đơn có yêu cầu hoàn",
          operations.current.returnRequestedOrders,
          operations.previous.returnRequestedOrders,
        ],
        [
          "Tỷ lệ giao",
          operations.current.deliveredRate,
          operations.previous.deliveredRate,
        ],
        [
          "Tỷ lệ hủy",
          operations.current.cancelRate,
          operations.previous.cancelRate,
        ],
        [
          "Tỷ lệ hoàn",
          operations.current.returnRate,
          operations.previous.returnRate,
        ],
      ],
    },
    {
      name: "Tăng trưởng",
      rows: [
        ["Ngày", "Doanh thu gộp (VND)", "Số đơn"],
        ...growth.points.map((point) => [
          point.date,
          money(point.revenue),
          point.orders,
        ]),
        ["Tổng", money(growth.totalRevenue), growth.totalOrders],
        [
          "Tổng kỳ trước",
          money(growth.previousTotalRevenue),
          growth.previousTotalOrders,
        ],
      ],
    },
    {
      name: "Top sản phẩm",
      rows: [
        ["Mã sản phẩm", "Tên sản phẩm", "Số lượng bán", "Doanh thu (VND)"],
        ...top.items.map((item) => [
          item.productId,
          item.name,
          item.unitsSold,
          money(item.revenue),
        ]),
      ],
    },
  ]
}
