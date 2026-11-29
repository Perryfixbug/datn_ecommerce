import { BadRequestException, Injectable } from "@nestjs/common"
import { Prisma } from "../../../generated/prisma/client.js"
import type { z } from "zod"
import {
  AnalyticsGetOverviewQueryParams,
  AnalyticsGetOverviewResponse,
  AnalyticsGetFinanceResponse,
  AnalyticsGetGrowthResponse,
  AnalyticsGetOperationsResponse,
  AnalyticsGetRankingResponse,
} from "../../../../../packages/api-contract/src/generated/admin.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"

export type OverviewQuery = z.infer<typeof AnalyticsGetOverviewQueryParams>
type Overview = z.infer<typeof AnalyticsGetOverviewResponse>
type Finance = z.infer<typeof AnalyticsGetFinanceResponse>
type Operations = z.infer<typeof AnalyticsGetOperationsResponse>
type Growth = z.infer<typeof AnalyticsGetGrowthResponse>
type Ranking = z.infer<typeof AnalyticsGetRankingResponse>

type ProductRow = { productId: bigint; name: string; unitsSold: bigint }
type StoreRow = { storeId: bigint; name: string; netRevenue: Prisma.Decimal }

@Injectable()
export class AdminAnalyticsService {
  constructor(private readonly db: PrismaService) {}

  async overview(query: OverviewQuery): Promise<Overview> {
    const { from, to } = this.range(query, new Date())
    const rows = await this.db.donHang.groupBy({
      by: ["trangThai"],
      where: { thoiGianDat: { ...(from ? { gte: from } : {}), lt: to } },
      _count: { _all: true },
    })
    const byStatus = { Cho: 0, ThanhCong: 0, ThatBai: 0, Huy: 0 }
    for (const row of rows) {
      if (row.trangThai in byStatus)
        byStatus[row.trangThai as keyof typeof byStatus] = row._count._all
    }
    return {
      from: from?.toISOString() ?? null,
      to: to.toISOString(),
      totalOrders: Object.values(byStatus).reduce(
        (total, count) => total + count,
        0
      ),
      byStatus,
    }
  }

  async finance(query: OverviewQuery): Promise<Finance> {
    const asOf = new Date()
    const { from, to } = this.range(query, asOf)
    const where = {
      thoiGianHoanTat: { ...(from ? { gte: from } : {}), lt: to },
    }
    return this.db.$transaction(
      async (tx) => {
        const transactions = await tx.giaoDichVi.groupBy({
          by: ["loai"],
          where: {
            ...where,
            trangThai: "ThanhCong",
            loai: { in: ["ThanhToan", "HoanTien"] },
          },
          _sum: { soTien: true },
        })
        const buyers = await tx.viDienTu.aggregate({
          where: { nguoiDung: { vaiTro: "NguoiMua" } },
          _sum: { soDu: true },
        })
        const sellers = await tx.viDienTu.aggregate({
          where: { nguoiDung: { vaiTro: "NguoiBan" } },
          _sum: { soDu: true },
        })
        const total = (loai: string) =>
          transactions
            .find((row) => row.loai === loai)
            ?._sum.soTien?.toFixed(0) ?? "0"
        return {
          from: from?.toISOString() ?? null,
          to: to.toISOString(),
          totalPayments: total("ThanhToan"),
          totalRefunds: total("HoanTien"),
          walletBalances: {
            buyers: buyers._sum.soDu?.toFixed(0) ?? "0",
            sellers: sellers._sum.soDu?.toFixed(0) ?? "0",
            asOf: asOf.toISOString(),
          },
        }
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
    )
  }

  async operations(query: OverviewQuery): Promise<Operations> {
    const { from, to } = this.range(query, new Date())
    const rows = await this.db.donHang.groupBy({
      by: ["trangThai"],
      where: { thoiGianDat: { ...(from ? { gte: from } : {}), lt: to } },
      _count: { _all: true },
    })
    const totalOrders = rows.reduce((total, row) => total + row._count._all, 0)
    const cancelledOrders =
      rows.find((row) => row.trangThai === "Huy")?._count._all ?? 0
    return {
      from: from?.toISOString() ?? null,
      to: to.toISOString(),
      totalOrders,
      cancelledOrders,
      cancelRate: totalOrders === 0 ? null : cancelledOrders / totalOrders,
    }
  }

  async growth(query: OverviewQuery): Promise<Growth> {
    const now = new Date()
    const { from, to } = this.range(
      query.from ? query : { ...query, period: "last7Days" },
      now
    )
    const start = from!
    const points = await this.db.$transaction(
      async (tx) => {
        const result = []
        for (const end of [start, to]) {
          const inactiveCutoff = new Date(end)
          inactiveCutoff.setUTCMonth(inactiveCutoff.getUTCMonth() - 6)
          const createdAt = { lt: end }
          const [totalUsers, totalStores, inactiveUsers] = await Promise.all([
            tx.nguoiDung.count({ where: { createdAt } }),
            tx.cuaHang.count({ where: { createdAt } }),
            end === to
              ? tx.nguoiDung.count({
                  where: {
                    createdAt,
                    OR: [
                      { lanDangNhapCuoi: null },
                      { lanDangNhapCuoi: { lt: inactiveCutoff } },
                    ],
                  },
                })
              : Promise.resolve(null),
          ])
          result.push({
            to: end.toISOString(),
            totalUsers,
            totalStores,
            inactiveUsers,
          })
        }
        return result
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
    )
    return { from: start.toISOString(), to: to.toISOString(), points }
  }

  async ranking(query: OverviewQuery): Promise<Ranking> {
    const { from, to } = this.range(query, new Date())
    const filter = from
      ? Prisma.sql`AND pay."thoiGianHoanTat" >= ${from}`
      : Prisma.empty
    const paidOrders = Prisma.sql`
      SELECT pay."idDonHang" FROM "GiaoDichVi" pay
      WHERE pay."loai" = 'ThanhToan' AND pay."trangThai" = 'ThanhCong'
        AND pay."thoiGianHoanTat" < ${to} ${filter}
    `
    return this.db.$transaction(
      async (tx) => {
        const products = await tx.$queryRaw<ProductRow[]>(Prisma.sql`
          SELECT sp."idSanPham" AS "productId", sp."tenSanPham" AS name,
            SUM(line."soLuong")::bigint AS "unitsSold"
          FROM "ChiTietDonHang" line
          JOIN "BienThe" bt ON bt."idBienThe" = line."idBienThe"
          JOIN "SanPham" sp ON sp."idSanPham" = bt."idSanPham"
          JOIN "DonHangRieng" sub ON sub."idDonHang" = line."idDonHang" AND sub."idCuaHang" = line."idCuaHang"
          WHERE line."idDonHang" IN (${paidOrders})
            AND sub."trangThaiDon" <> 'DaHuy'
          GROUP BY sp."idSanPham", sp."tenSanPham"
          ORDER BY "unitsSold" DESC, sp."idSanPham" ASC LIMIT 10
        `)
        const stores = await tx.$queryRaw<StoreRow[]>(Prisma.sql`
          SELECT shop."idCuaHang" AS "storeId", shop."tenShop" AS name,
            SUM(totals.amount - COALESCE(refunds.amount, 0)) AS "netRevenue"
          FROM (
            SELECT line."idDonHang", line."idCuaHang",
              SUM(line."donGia" * line."soLuong" - line."giamGiaPhanBo") AS amount
            FROM "ChiTietDonHang" line
            JOIN "DonHangRieng" sub ON sub."idDonHang" = line."idDonHang" AND sub."idCuaHang" = line."idCuaHang"
            WHERE line."idDonHang" IN (${paidOrders})
              AND sub."trangThaiDon" <> 'DaHuy'
            GROUP BY line."idDonHang", line."idCuaHang"
          ) totals
          JOIN "CuaHang" shop ON shop."idCuaHang" = totals."idCuaHang"
          LEFT JOIN (
            SELECT refund."idDonHang", refund."idCuaHang", SUM(refund."soTien") AS amount
            FROM "GiaoDichVi" refund
            WHERE refund."loai" = 'HoanTien' AND refund."trangThai" = 'ThanhCong'
              AND refund."thoiGianHoanTat" < ${to}
            GROUP BY refund."idDonHang", refund."idCuaHang"
          ) refunds ON refunds."idDonHang" = totals."idDonHang" AND refunds."idCuaHang" = totals."idCuaHang"
          GROUP BY shop."idCuaHang", shop."tenShop"
          ORDER BY "netRevenue" DESC, shop."idCuaHang" ASC LIMIT 10
        `)
        return {
          from: from?.toISOString() ?? null,
          to: to.toISOString(),
          products: products.map((row) => ({
            productId: row.productId.toString(),
            name: row.name,
            unitsSold: Number(row.unitsSold),
          })),
          stores: stores.map((row) => ({
            storeId: row.storeId.toString(),
            name: row.name,
            netRevenue: row.netRevenue.toFixed(0),
          })),
        }
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
    )
  }

  private range(query: OverviewQuery, now: Date) {
    const from =
      query.period === "last7Days"
        ? new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
        : query.from
          ? new Date(query.from)
          : null
    const to = query.to ? new Date(query.to) : now
    if (from && (from >= to || to > now))
      throw new BadRequestException({
        code: "VALIDATION_ERROR",
        message: "Khoảng thời gian không hợp lệ",
      })

    return { from, to }
  }
}
