import "reflect-metadata"
import { ConfigService } from "@nestjs/config"
import { Prisma } from "../generated/prisma/client.js"
import type { INestApplication } from "@nestjs/common"
import { Test } from "@nestjs/testing"
import request from "supertest"
import {
  AnalyticsGetFinanceResponse,
  AnalyticsGetGrowthResponse,
  AnalyticsGetOperationsResponse,
  AnalyticsGetOverviewResponse,
  AnalyticsGetRankingResponse,
} from "../../../packages/api-contract/src/generated/admin.js"
import { ApiExceptionFilter } from "../src/common/filters/api-exception.filter.js"
import { PrismaService } from "../src/infrastructure/database/prisma.service.js"
import { RedisService } from "../src/infrastructure/redis/redis.service.js"
import { AdminAnalyticsController } from "../src/modules/admin-analytics/admin-analytics.controller.js"
import { AdminAnalyticsService } from "../src/modules/admin-analytics/admin-analytics.service.js"
import { AnalyticsPermissionsGuard } from "../src/modules/admin-analytics/analytics-permissions.guard.js"
import { AccessTokenGuard } from "../src/modules/auth/access-token.guard.js"
import { JwtService } from "../src/modules/auth/jwt.service.js"

const orders = [
  { thoiGianDat: new Date("2026-11-21T11:59:59.000Z"), trangThai: "Huy" },
  { thoiGianDat: new Date("2026-11-21T12:00:00.000Z"), trangThai: "Cho" },
  { thoiGianDat: new Date("2026-11-22T12:00:00.000Z"), trangThai: "ThanhCong" },
  { thoiGianDat: new Date("2026-11-23T12:00:00.000Z"), trangThai: "ThatBai" },
  { thoiGianDat: new Date("2999-01-01T00:00:00.000Z"), trangThai: "Cho" },
]

const transactions = [
  {
    loai: "ThanhToan",
    trangThai: "ThanhCong",
    soTien: new Prisma.Decimal("900719925474099"),
    thoiGianHoanTat: new Date("2026-11-21T11:59:59Z"),
  },
  {
    loai: "ThanhToan",
    trangThai: "ThanhCong",
    soTien: new Prisma.Decimal("900719925474098"),
    thoiGianHoanTat: new Date("2026-11-21T12:00:00Z"),
  },
  {
    loai: "ThanhToan",
    trangThai: "ThanhCong",
    soTien: new Prisma.Decimal("10"),
    thoiGianHoanTat: new Date("2026-11-22T11:59:59Z"),
  },
  {
    loai: "HoanTien",
    trangThai: "ThanhCong",
    soTien: new Prisma.Decimal("3"),
    thoiGianHoanTat: new Date("2026-11-21T12:00:00Z"),
  },
  {
    loai: "ThanhToan",
    trangThai: "ThanhCong",
    soTien: new Prisma.Decimal("8"),
    thoiGianHoanTat: new Date("2026-11-22T12:00:00Z"),
  },
  {
    loai: "ThanhToan",
    trangThai: "DangXuLy",
    soTien: new Prisma.Decimal("100"),
    thoiGianHoanTat: new Date("2026-11-21T12:00:00Z"),
  },
  {
    loai: "ThanhToan",
    trangThai: "ThanhCong",
    soTien: new Prisma.Decimal("200"),
    thoiGianHoanTat: null,
  },
  {
    loai: "NhanTien",
    trangThai: "ThanhCong",
    soTien: new Prisma.Decimal("300"),
    thoiGianHoanTat: new Date("2026-11-21T12:00:00Z"),
  },
  {
    loai: "PhiSan",
    trangThai: "ThanhCong",
    soTien: new Prisma.Decimal("400"),
    thoiGianHoanTat: new Date("2026-11-21T12:00:00Z"),
  },
]
const wallets = [
  { vaiTro: "NguoiMua", soDu: new Prisma.Decimal("900719925474099") },
  { vaiTro: "NguoiMua", soDu: new Prisma.Decimal("2") },
  { vaiTro: "NguoiBan", soDu: new Prisma.Decimal("51") },
  { vaiTro: "NhanVien", soDu: new Prisma.Decimal("999") },
]

describe("Admin analytics overview HTTP", () => {
  let app: INestApplication
  let staffToken: string
  let buyerToken: string
  let job = "QuanTriVien"
  let active = true
  let reads = 0
  const db = {
    nguoiDung: {
      findUnique: async ({ where }: { where: { idNguoiDung: bigint } }) => ({
        trangThai: active ? "HoatDong" : "BiKhoa",
        authVersion: 0,
        vaiTro: where.idNguoiDung === 2n ? "NguoiMua" : "NhanVien",
      }),
      count: async ({
        where,
      }: {
        where: { createdAt: { lt: Date }; OR?: unknown[] }
      }) => {
        reads++
        return where.OR
          ? 1
          : where.createdAt.lt >= new Date("2026-11-22T00:00:00Z")
            ? 3
            : 2
      },
    },
    cuaHang: {
      count: async ({ where }: { where: { createdAt: { lt: Date } } }) => {
        reads++
        return where.createdAt.lt >= new Date("2026-11-22T00:00:00Z") ? 2 : 1
      },
    },
    nhanVienSan: {
      findUnique: async () => ({
        chucVu: job,
        nguoiDung: {
          vaiTro: "NhanVien",
          trangThai: active ? "HoatDong" : "BiKhoa",
        },
      }),
    },
    donHang: {
      groupBy: async ({
        where,
      }: {
        where: { thoiGianDat: { gte?: Date; lt: Date } }
      }) => {
        reads++
        const filtered = orders.filter(
          (row) =>
            (!where.thoiGianDat.gte ||
              row.thoiGianDat >= where.thoiGianDat.gte) &&
            row.thoiGianDat < where.thoiGianDat.lt
        )
        return ["Cho", "ThanhCong", "ThatBai", "Huy"]
          .map((trangThai) => ({
            trangThai,
            _count: {
              _all: filtered.filter((row) => row.trangThai === trangThai)
                .length,
            },
          }))
          .filter((row) => row._count._all > 0)
      },
    },
    giaoDichVi: {
      groupBy: async ({
        where,
      }: {
        where: {
          trangThai: string
          loai: { in: string[] }
          thoiGianHoanTat: { gte?: Date; lt: Date }
        }
      }) => {
        reads++
        return where.loai.in.map((loai) => ({
          loai,
          _sum: {
            soTien: transactions
              .filter(
                (row) => row.loai === loai && row.trangThai === where.trangThai
              )
              .filter(
                (row) =>
                  row.thoiGianHoanTat !== null &&
                  (!where.thoiGianHoanTat.gte ||
                    row.thoiGianHoanTat >= where.thoiGianHoanTat.gte) &&
                  row.thoiGianHoanTat < where.thoiGianHoanTat.lt
              )
              .reduce(
                (sum, row) => sum.plus(row.soTien),
                new Prisma.Decimal(0)
              ),
          },
        }))
      },
    },
    viDienTu: {
      aggregate: async ({
        where,
      }: {
        where: { nguoiDung: { vaiTro: string } }
      }) => {
        reads++
        return {
          _sum: {
            soDu: wallets
              .filter((wallet) => wallet.vaiTro === where.nguoiDung.vaiTro)
              .reduce(
                (sum, wallet) => sum.plus(wallet.soDu),
                new Prisma.Decimal(0)
              ),
          },
        }
      },
    },
    $queryRaw: async (query: unknown) => {
      reads++
      const sql = String((query as { sql?: string }).sql ?? "")
      const dates =
        (query as { values?: unknown[] }).values?.filter(
          (value): value is Date => value instanceof Date
        ) ?? []
      if (
        dates.some(
          (value) => value.getTime() === Date.parse("2026-11-20T00:00:00Z")
        ) &&
        !dates.some(
          (value) => value.getTime() === Date.parse("2026-11-23T00:00:00Z")
        )
      )
        return []
      if (sql.includes('"SanPham" sp'))
        return [{ productId: 11n, name: "Ghế", unitsSold: 4n }]
      return [
        {
          storeId: 22n,
          name: "Nội thất",
          netRevenue: new Prisma.Decimal("900719925474098"),
        },
      ]
    },
    $transaction: async (work: (tx: unknown) => Promise<unknown>) => work(db),
  }
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AdminAnalyticsController],
      providers: [
        AdminAnalyticsService,
        AnalyticsPermissionsGuard,
        AccessTokenGuard,
        JwtService,
        {
          provide: ConfigService,
          useValue: { get: () => "test-secret-at-least-32-characters-long" },
        },
        { provide: PrismaService, useValue: db },
        {
          provide: RedisService,
          useValue: { isBlacklisted: async () => false },
        },
      ],
    }).compile()
    app = module.createNestApplication()
    app.setGlobalPrefix("api/v1")
    app.useGlobalFilters(new ApiExceptionFilter())
    await app.init()
    const jwt = module.get(JwtService)
    staffToken = await jwt.signAccessToken({
      id: "1",
      role: "NhanVien",
      name: "Staff",
      email: "staff@example.test",
    })
    buyerToken = await jwt.signAccessToken({
      id: "2",
      role: "NguoiMua",
      name: "Buyer",
      email: "buyer@example.test",
    })
  })
  beforeEach(() => {
    job = "QuanTriVien"
    active = true
    reads = 0
  })
  afterAll(async () => {
    await app?.close()
  })

  const get = (query: Record<string, string> = {}, token = staffToken) =>
    request(app.getHttpServer())
      .get("/api/v1/admin/analytics/overview")
      .query(query)
      .auth(token, { type: "bearer" })

  const finance = (query: Record<string, string> = {}, token = staffToken) =>
    request(app.getHttpServer())
      .get("/api/v1/admin/analytics/finance")
      .query(query)
      .auth(token, { type: "bearer" })

  const operations = (query: Record<string, string> = {}, token = staffToken) =>
    request(app.getHttpServer())
      .get("/api/v1/admin/analytics/operations")
      .query(query)
      .auth(token, { type: "bearer" })

  const growth = (query: Record<string, string> = {}, token = staffToken) =>
    request(app.getHttpServer())
      .get("/api/v1/admin/analytics/growth")
      .query(query)
      .auth(token, { type: "bearer" })

  const ranking = (query: Record<string, string> = {}, token = staffToken) =>
    request(app.getHttpServer())
      .get("/api/v1/admin/analytics/ranking")
      .query(query)
      .auth(token, { type: "bearer" })

  it("returns endpoint snapshots and counts users without a login in six months", async () => {
    job = "NhanVienVanHanh"
    const response = await growth({
      from: "2026-11-20T00:00:00Z",
      to: "2026-11-23T00:00:00Z",
    }).expect(200)
    expect(AnalyticsGetGrowthResponse.safeParse(response.body).success).toBe(
      true
    )
    expect(response.body.points).toEqual([
      {
        to: "2026-11-20T00:00:00.000Z",
        totalUsers: 2,
        totalStores: 1,
        inactiveUsers: null,
      },
      {
        to: "2026-11-23T00:00:00.000Z",
        totalUsers: 3,
        totalStores: 2,
        inactiveUsers: 1,
      },
    ])
  })

  it("restricts analytics and rejects invalid ranges before any analytics reads", async () => {
    await request(app.getHttpServer())
      .get("/api/v1/admin/analytics/growth")
      .expect(401)
    await ranking({}, buyerToken).expect(403)
    job = "KiemDuyetVien"
    await growth().expect(403)
    job = "QuanTriVien"
    await growth({ from: "2026-11-20T00:00:00Z" }).expect(400)
    await ranking({
      from: "2026-11-20T00:00:00Z",
      to: "2999-01-01T00:00:00Z",
    }).expect(400)
    expect(reads).toBe(0)
  })

  it("ranks paid products and stores with refunds excluded from store revenue", async () => {
    const response = await ranking({
      from: "2026-11-20T00:00:00Z",
      to: "2026-11-23T00:00:00Z",
    }).expect(200)
    expect(AnalyticsGetRankingResponse.safeParse(response.body).success).toBe(
      true
    )
    expect(response.body).toEqual({
      from: "2026-11-20T00:00:00.000Z",
      to: "2026-11-23T00:00:00.000Z",
      products: [{ productId: "11", name: "Ghế", unitsSold: 4 }],
      stores: [
        { storeId: "22", name: "Nội thất", netRevenue: "900719925474098" },
      ],
    })
  })

  it("returns empty rankings when no completed payment falls in the range", async () => {
    const response = await ranking({
      from: "2026-11-19T00:00:00Z",
      to: "2026-11-20T00:00:00Z",
    }).expect(200)
    expect(response.body.products).toEqual([])
    expect(response.body.stores).toEqual([])
  })

  it("limits operations analytics to active operations staff or administrators", async () => {
    await request(app.getHttpServer())
      .get("/api/v1/admin/analytics/operations")
      .expect(401)
    await operations({}, buyerToken).expect(403)
    job = "KiemDuyetVien"
    await operations().expect(403)
    active = false
    await operations().expect(401)
    expect(reads).toBe(0)
  })

  it("computes the cancelled share of all orders placed in the selected half-open interval", async () => {
    job = "NhanVienVanHanh"
    const response = await operations({
      from: "2026-11-21T11:59:59Z",
      to: "2026-11-22T12:00:00Z",
    }).expect(200)
    expect(
      AnalyticsGetOperationsResponse.safeParse(response.body).success
    ).toBe(true)
    expect(response.body).toEqual({
      from: "2026-11-21T11:59:59.000Z",
      to: "2026-11-22T12:00:00.000Z",
      totalOrders: 2,
      cancelledOrders: 1,
      cancelRate: 0.5,
    })
  })

  it("returns null cancellation rate for an empty period", async () => {
    const response = await operations({
      from: "2026-11-24T00:00:00Z",
      to: "2026-11-25T00:00:00Z",
    }).expect(200)
    expect(response.body).toMatchObject({
      totalOrders: 0,
      cancelledOrders: 0,
      cancelRate: null,
    })
  })

  it("rejects invalid operations filters before reading orders", async () => {
    for (const query of [
      { from: "2026-11-21T00:00:00Z" },
      {
        period: "last7Days",
        from: "2026-11-21T00:00:00Z",
        to: "2026-11-22T00:00:00Z",
      },
      { from: "2026-11-22T00:00:00Z", to: "2026-11-21T00:00:00Z" },
      { from: "2026-11-21T00:00:00Z", to: "2999-01-01T00:00:00Z" },
    ])
      await operations(query).expect(400)
    expect(reads).toBe(0)
  })

  it("restricts financial data to active authorized staff", async () => {
    await request(app.getHttpServer())
      .get("/api/v1/admin/analytics/finance")
      .expect(401)
    await finance({}, buyerToken).expect(403)
    job = "KiemDuyetVien"
    await finance().expect(403)
    active = false
    await finance().expect(401)
    expect(reads).toBe(0)
  })

  it("returns completed payments and refunds in a half-open interval with current wallet balances", async () => {
    job = "NhanVienVanHanh"
    const response = await finance({
      from: "2026-11-21T12:00:00Z",
      to: "2026-11-22T12:00:00Z",
    }).expect(200)
    expect(AnalyticsGetFinanceResponse.safeParse(response.body).success).toBe(
      true
    )
    expect(response.body).toMatchObject({
      from: "2026-11-21T12:00:00.000Z",
      to: "2026-11-22T12:00:00.000Z",
      totalPayments: "900719925474108",
      totalRefunds: "3",
      walletBalances: { buyers: "900719925474101", sellers: "51" },
    })
    expect(
      Date.parse(response.body.walletBalances.asOf)
    ).toBeGreaterThanOrEqual(Date.parse(response.body.to))
  })

  it("returns zero money for an empty period while preserving wallet snapshots", async () => {
    const response = await finance({
      from: "2026-11-24T00:00:00Z",
      to: "2026-11-25T00:00:00Z",
    }).expect(200)
    expect(response.body).toMatchObject({
      totalPayments: "0",
      totalRefunds: "0",
      walletBalances: { buyers: "900719925474101", sellers: "51" },
    })
  })

  it("rejects invalid financial intervals before reading financial data", async () => {
    for (const query of [
      { from: "2026-11-21T00:00:00Z" },
      {
        period: "last7Days",
        from: "2026-11-21T00:00:00Z",
        to: "2026-11-22T00:00:00Z",
      },
      { from: "2026-11-22T00:00:00Z", to: "2026-11-21T00:00:00Z" },
      { from: "2026-11-21T00:00:00Z", to: "2999-01-01T00:00:00Z" },
    ])
      await finance(query).expect(400)
    expect(reads).toBe(0)
  })

  it("requires an active authorized staff member before querying orders", async () => {
    await request(app.getHttpServer())
      .get("/api/v1/admin/analytics/overview")
      .expect(401)
    await get({}, buyerToken).expect(403)
    job = "KiemDuyetVien"
    await get().expect(403)
    active = false
    await get().expect(401)
    expect(reads).toBe(0)
  })

  it("counts orders before the request instant by status without money fields", async () => {
    const response = await get().expect(200)
    expect(AnalyticsGetOverviewResponse.safeParse(response.body).success).toBe(
      true
    )
    expect(response.body).toMatchObject({
      totalOrders: 4,
      byStatus: { Cho: 1, ThanhCong: 1, ThatBai: 1, Huy: 1 },
    })
    expect(response.body.from).toBeNull()
    expect(Object.keys(response.body).sort()).toEqual([
      "byStatus",
      "from",
      "to",
      "totalOrders",
    ])
  })

  it("filters the last seven full days and includes the lower boundary", async () => {
    job = "NhanVienVanHanh"
    const response = await get({ period: "last7Days" }).expect(200)
    const inPeriod = orders.filter(
      (row) =>
        row.thoiGianDat >= new Date(response.body.from) &&
        row.thoiGianDat < new Date(response.body.to)
    )
    expect(response.body.totalOrders).toBe(inPeriod.length)
    expect(response.body.byStatus).toEqual({
      Cho: inPeriod.filter((row) => row.trangThai === "Cho").length,
      ThanhCong: inPeriod.filter((row) => row.trangThai === "ThanhCong").length,
      ThatBai: inPeriod.filter((row) => row.trangThai === "ThatBai").length,
      Huy: inPeriod.filter((row) => row.trangThai === "Huy").length,
    })
    expect(Date.parse(response.body.to) - Date.parse(response.body.from)).toBe(
      7 * 24 * 60 * 60 * 1000
    )
  })

  it("filters custom UTC half-open intervals and returns zero for empty sets", async () => {
    const response = await get({
      from: "2026-11-21T12:00:00.000Z",
      to: "2026-11-22T12:00:00.000Z",
    }).expect(200)
    expect(response.body).toEqual({
      from: "2026-11-21T12:00:00.000Z",
      to: "2026-11-22T12:00:00.000Z",
      totalOrders: 1,
      byStatus: { Cho: 1, ThanhCong: 0, ThatBai: 0, Huy: 0 },
    })
    const empty = await get({
      from: "2026-11-24T00:00:00.000Z",
      to: "2026-11-25T00:00:00.000Z",
    }).expect(200)
    expect(empty.body.totalOrders).toBe(0)
    expect(empty.body.byStatus).toEqual({
      Cho: 0,
      ThanhCong: 0,
      ThatBai: 0,
      Huy: 0,
    })
  })

  it("rejects invalid time ranges and conflicting presets before querying orders", async () => {
    for (const query of [
      { from: "2026-11-22T00:00:00Z" },
      { to: "2026-11-23T00:00:00Z" },
      { from: "2026-11-24T00:00:00Z", to: "2026-11-23T00:00:00Z" },
      {
        period: "last7Days",
        from: "2026-11-21T00:00:00Z",
        to: "2026-11-22T00:00:00Z",
      },
      { period: "last30Days" },
      { from: "bad", to: "2026-11-22T00:00:00Z" },
      { from: "2026-11-21T00:00:00Z", to: "2026-99-22T00:00:00Z" },
      { from: "2026-11-21T00:00:00Z", to: "2999-01-01T00:00:00Z" },
    ])
      await get(query).expect(400)
    expect(reads).toBe(0)
  })
})
