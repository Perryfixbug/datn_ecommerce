import "reflect-metadata"
import type { INestApplication } from "@nestjs/common"
import { inflateRawSync } from "node:zlib"
import request from "supertest"
import {
  SellerAnalyticsGetFinanceResponse,
  SellerAnalyticsGetGrowthResponse,
  SellerAnalyticsGetOperationsResponse,
  SellerAnalyticsGetOverviewResponse,
  SellerAnalyticsGetTopProductsResponse,
  SellerMarketingAnalyticsGetMarketingResponse,
} from "../../../packages/api-contract/src/generated/shop.js"
import {
  resolvePeriod,
  vietnamDays,
} from "../src/modules/seller-analytics/analytics-period.js"
import {
  SellerAnalyticsController,
  SellerMarketingAnalyticsController,
} from "../src/modules/seller-analytics/seller-analytics.controller.js"
import { SellerAnalyticsService } from "../src/modules/seller-analytics/seller-analytics.service.js"
import { writeWorkbook } from "../src/modules/seller-analytics/xlsx-writer.js"
import { FakeDb } from "./shop-fake-db.js"
import {
  BUYER_A,
  BUYER_B,
  DAY,
  SELLER,
  createShopApp,
  seed,
} from "./shop-test-app.js"

const OTHER_SELLER = 4n
const HOUR = 3_600_000

/** Giải nén ZIP tối thiểu (deflate) để kiểm tra nội dung tệp .xlsx. */
function unzip(buffer: Buffer) {
  const files = new Map<string, string>()
  let offset = 0
  while (buffer.readUInt32LE(offset) === 0x04034b50) {
    const method = buffer.readUInt16LE(offset + 8)
    const size = buffer.readUInt32LE(offset + 18)
    const nameLength = buffer.readUInt16LE(offset + 26)
    const extra = buffer.readUInt16LE(offset + 28)
    const name = buffer.toString("utf8", offset + 30, offset + 30 + nameLength)
    const start = offset + 30 + nameLength + extra
    const data = buffer.subarray(start, start + size)
    files.set(
      name,
      (method === 8 ? inflateRawSync(data) : data).toString("utf8")
    )
    offset = start + size
  }
  return files
}

describe("Kỳ thống kê người bán (S-049)", () => {
  const now = new Date("2026-11-29T05:30:00Z")

  it("mặc định 30 ngày, kỳ trước cùng độ dài", () => {
    const period = resolvePeriod({}, now)
    expect(period.to).toEqual(now)
    expect(period.from).toEqual(new Date(now.getTime() - 30 * DAY))
    expect(period.previousFrom).toEqual(new Date(now.getTime() - 60 * DAY))
    expect(period.previousTo).toEqual(period.from)
    expect(resolvePeriod({ period: "last7Days" }, now).from).toEqual(
      new Date(now.getTime() - 7 * DAY)
    )
  })

  it("hôm nay tính từ 00:00 Asia/Ho_Chi_Minh", () => {
    const period = resolvePeriod({ period: "today" }, now)
    expect(period.from.toISOString()).toBe("2026-11-28T17:00:00.000Z")
    expect(period.previousFrom.toISOString()).toBe("2026-11-28T04:30:00.000Z")
    expect(vietnamDays(period.from, period.to)).toEqual(["2026-11-29"])
  })

  it("khoảng tùy chọn: hợp lệ, tối đa 366 ngày, không vượt hiện tại", () => {
    const period = resolvePeriod(
      { from: "2026-11-01T00:00:00+07:00", to: "2026-11-03T12:00:00+07:00" },
      now
    )
    expect(vietnamDays(period.from, period.to)).toEqual([
      "2026-11-01",
      "2026-11-02",
      "2026-11-03",
    ])
    expect(() =>
      resolvePeriod(
        { from: "2025-11-26T23:59:59Z", to: "2026-11-28T00:00:00Z" },
        now
      )
    ).toThrow()
    expect(() =>
      resolvePeriod(
        { from: "2025-11-27T00:00:00Z", to: "2026-11-28T00:00:00Z" },
        now
      )
    ).not.toThrow()
    expect(() =>
      resolvePeriod(
        { from: "2026-11-28T00:00:00Z", to: "2026-11-30T00:00:00Z" },
        now
      )
    ).toThrow()
  })
})

describe("Trình ghi XLSX tối thiểu (S-051)", () => {
  it("đóng gói workbook có sheet, chuỗi thoát XML và số", () => {
    const files = unzip(
      writeWorkbook([
        { name: "Tài chính", rows: [["A & B <c>", 12n, null, 1.5]] },
        { name: "Hai", rows: [[123456789012345678901n]] },
      ])
    )
    expect([...files.keys()]).toEqual([
      "[Content_Types].xml",
      "_rels/.rels",
      "xl/workbook.xml",
      "xl/_rels/workbook.xml.rels",
      "xl/worksheets/sheet1.xml",
      "xl/worksheets/sheet2.xml",
    ])
    expect(files.get("xl/workbook.xml")).toContain('name="Tài chính"')
    const sheet = files.get("xl/worksheets/sheet1.xml")!
    expect(sheet).toContain("A &amp; B &lt;c&gt;")
    expect(sheet).toContain('<c r="B1"><v>12</v></c>')
    expect(sheet).toContain('<c r="D1"><v>1.5</v></c>')
    expect(files.get("xl/worksheets/sheet2.xml")).toContain(
      "123456789012345678901"
    )
  })
})

describe("API thống kê người bán (S-045–S-051, S-062)", () => {
  let app: INestApplication
  let fake: FakeDb
  const tokens = new Map<bigint, string>()
  const now = Date.now()
  const ago = (days: number) => new Date(now - days * DAY)

  beforeAll(async () => {
    fake = new FakeDb()
    const created = await createShopApp(
      fake,
      [SellerAnalyticsController, SellerMarketingAnalyticsController],
      [SellerAnalyticsService]
    )
    app = created.app
    tokens.set(SELLER, await created.token(SELLER, "NguoiBan"))
    tokens.set(OTHER_SELLER, await created.token(OTHER_SELLER, "NguoiBan"))
    tokens.set(BUYER_A, await created.token(BUYER_A))
  })
  afterAll(async () => {
    await app?.close()
  })

  type Spec = {
    id: bigint
    store?: bigint
    method: string
    paid?: boolean
    placedDaysAgo: number
    paidDaysAgo?: number
    status: string
    deliveredDaysAgo?: number
    voucher?: bigint
    lines: [bigint, number, string, string?][]
  }

  beforeEach(() => {
    fake.tables = seed(new Date(now))
    fake.tables.nguoiDung!.push({
      idNguoiDung: OTHER_SELLER,
      vaiTro: "NguoiBan",
      trangThai: "HoatDong",
      authVersion: 0,
    })
    fake.tables.cuaHang!.push({
      idCuaHang: 20n,
      idNguoiBan: OTHER_SELLER,
      tenShop: "Shop Khác",
      trangThai: "HoatDong",
      trangThaiXacMinh: "DaXacMinh",
    })
    fake.tables.sanPham!.push({
      idSanPham: 103n,
      idCuaHang: 10n,
      tenSanPham: "Ghế hiện tại",
      anh: "/p/103.jpg",
      trangThai: "Hien",
      deletedAt: ago(1),
    })
    fake.tables.bienThe!.push({
      idBienThe: 1003n,
      idSanPham: 103n,
      tenBienThe: "Xám",
      gia: "50000",
      tonKho: 0,
      deletedAt: null,
    })
    const specs: Spec[] = [
      // A: ví, đã nhận và giải ngân, dùng voucher 500.
      {
        id: 900n,
        method: "Vi",
        paid: true,
        placedDaysAgo: 2,
        paidDaysAgo: 2,
        status: "DaNhan",
        deliveredDaysAgo: 2,
        voucher: 500n,
        lines: [[1000n, 2, "100000", "20000"]],
      },
      // B: COD đã giao 3 ngày trước, đang hoàn hàng; sản phẩm đã xóa mềm.
      {
        id: 901n,
        method: "COD",
        placedDaysAgo: 5,
        status: "DangHoanHang",
        deliveredDaysAgo: 3,
        lines: [[1003n, 1, "50000"]],
      },
      // C: ví, đã hoàn tiền 4 ngày trước.
      {
        id: 902n,
        method: "Vi",
        paid: true,
        placedDaysAgo: 10,
        paidDaysAgo: 10,
        status: "DaHoanTien",
        deliveredDaysAgo: 8,
        lines: [[1000n, 1, "70000"]],
      },
      // D: QR chưa thanh toán.
      {
        id: 903n,
        method: "QR",
        placedDaysAgo: 1,
        status: "ChoXacNhan",
        lines: [[1000n, 1, "100000"]],
      },
      // E: COD chờ xác nhận.
      {
        id: 904n,
        method: "COD",
        placedDaysAgo: 1,
        status: "ChoXacNhan",
        lines: [[1000n, 1, "100000"]],
      },
      // F: ví, đã hủy và hoàn tiền; dùng voucher nhưng không tính.
      {
        id: 905n,
        method: "Vi",
        paid: true,
        placedDaysAgo: 3,
        paidDaysAgo: 3,
        status: "DaHuy",
        voucher: 500n,
        lines: [[1000n, 1, "30000", "3000"]],
      },
      // G: kỳ trước, đã nhận và giải ngân, dùng voucher 501.
      {
        id: 906n,
        method: "Vi",
        paid: true,
        placedDaysAgo: 40,
        paidDaysAgo: 40,
        status: "DaNhan",
        deliveredDaysAgo: 38,
        voucher: 501n,
        lines: [[1000n, 1, "40000"]],
      },
      // H: gian hàng khác của cùng người bán.
      {
        id: 907n,
        store: 11n,
        method: "Vi",
        paid: true,
        placedDaysAgo: 2,
        paidDaysAgo: 2,
        status: "DaGiao",
        deliveredDaysAgo: 1,
        lines: [[1001n, 1, "999"]],
      },
    ]
    fake.tables.donHang = specs.map((spec) => ({
      idDonHang: spec.id,
      idNguoiMua: BUYER_A,
      phuongThuc: spec.method,
      trangThai: spec.paid ? "ThanhCong" : "Cho",
      thoiGianDat: ago(spec.placedDaysAgo),
      thoiGianThanhCong:
        spec.paidDaysAgo === undefined ? null : ago(spec.paidDaysAgo),
    }))
    fake.tables.donHangRieng = specs.map((spec) => ({
      idDonHang: spec.id,
      idCuaHang: spec.store ?? 10n,
      trangThaiDon: spec.status,
      phiVanChuyen: "25000",
      idVoucher: spec.voucher ?? null,
      thoiGianGiao:
        spec.deliveredDaysAgo === undefined ? null : ago(spec.deliveredDaysAgo),
    }))
    fake.tables.chiTietDonHang = specs.flatMap((spec) =>
      spec.lines.map(([variant, soLuong, donGia, giamGiaPhanBo]) => ({
        idDonHang: spec.id,
        idCuaHang: spec.store ?? 10n,
        idBienThe: variant,
        tenSanPham: variant === 1003n ? "Ghế snapshot" : "Bàn gỗ",
        tenBienThe: "Mặc định",
        soLuong,
        donGia,
        giamGiaPhanBo: giamGiaPhanBo ?? "0",
      }))
    )
    const tx = (
      id: bigint,
      order: bigint,
      loai: string,
      soTien: string,
      daysAgo: number,
      store = 10n
    ) => ({
      idGiaoDich: id,
      idNguoiDung: loai === "NhanTien" ? SELLER : BUYER_A,
      idDonHang: order,
      idCuaHang: store,
      loai,
      soTien,
      trangThai: "ThanhCong",
      thoiGian: ago(daysAgo),
      thoiGianHoanTat: ago(daysAgo),
    })
    fake.tables.giaoDichVi = [
      tx(1n, 900n, "NhanTien", "160000", 1),
      tx(2n, 902n, "HoanTien", "70000", 4),
      tx(3n, 905n, "HoanTien", "27000", 2),
      tx(4n, 906n, "NhanTien", "40000", 35),
      tx(5n, 907n, "NhanTien", "999", 1, 11n),
    ]
    fake.tables.hoanHang = [
      { idDonHang: 901n, idCuaHang: 10n, trangThai: "ChoNguoiBan" },
      { idDonHang: 902n, idCuaHang: 10n, trangThai: "HoanTat" },
    ]
    fake.tables.danhGia = [
      { idDonHang: 900n, idCuaHang: 10n, idSanPham: 100n, phanHoiShop: null },
      {
        idDonHang: 906n,
        idCuaHang: 10n,
        idSanPham: 100n,
        phanHoiShop: "Cảm ơn",
      },
      { idDonHang: 907n, idCuaHang: 11n, idSanPham: 101n, phanHoiShop: null },
    ]
    fake.tables.danhGiaCuaHang = [
      { idDonHang: 900n, idCuaHang: 10n, phanHoiShop: null },
    ]
    fake.tables.tinNhan = [
      { idNguoiMua: BUYER_A, idCuaHang: 10n, benGui: "NguoiMua", daDoc: false },
      { idNguoiMua: BUYER_A, idCuaHang: 10n, benGui: "NguoiMua", daDoc: false },
      { idNguoiMua: BUYER_B, idCuaHang: 10n, benGui: "NguoiMua", daDoc: true },
      { idNguoiMua: BUYER_B, idCuaHang: 10n, benGui: "CuaHang", daDoc: false },
      { idNguoiMua: BUYER_B, idCuaHang: 11n, benGui: "NguoiMua", daDoc: false },
    ]
    fake.tables.videoNgan = [
      { idVideo: 700n, idCuaHang: 10n },
      { idVideo: 701n, idCuaHang: 10n },
      { idVideo: 702n, idCuaHang: 11n },
    ]
  })

  const get = (path: string, user = SELLER, store = 10n) =>
    request(app.getHttpServer())
      .get(`/api/v1/seller/stores/${store}/${path}`)
      .set("Authorization", tokens.get(user)!)

  it("yêu cầu phiên người bán và quyền sở hữu gian hàng", async () => {
    await request(app.getHttpServer())
      .get("/api/v1/seller/stores/10/analytics/overview")
      .expect(401)
    await get("analytics/overview", BUYER_A).expect(403)
    for (const path of [
      "analytics/overview",
      "analytics/finance",
      "analytics/operations",
      "analytics/growth",
      "analytics/top-products",
      "analytics/export",
      "marketing/analytics",
    ]) {
      const res = await get(path, OTHER_SELLER).expect(404)
      expect(res.body.error.code).toBe("NOT_FOUND")
    }
  })

  it("từ chối kỳ sai (S-049)", async () => {
    const at = (ms: number) => encodeURIComponent(new Date(ms).toISOString())
    for (const query of [
      "period=yesterday",
      `period=today&from=${at(now - DAY)}&to=${at(now - HOUR)}`,
      `from=${at(now - DAY)}`,
      `from=${at(now - HOUR)}&to=${at(now - DAY)}`,
      `from=${at(now - DAY)}&to=${at(now + DAY)}`,
      `from=${at(now - 400 * DAY)}&to=${at(now - DAY)}`,
      "from=2026-11-01&to=2026-11-02",
      "extra=1",
    ]) {
      const res = await get(`analytics/overview?${query}`).expect(400)
      expect(res.body.error.code).toBe("VALIDATION_ERROR")
    }
    await get("marketing/analytics?period=yesterday").expect(400)
    await get("analytics/export?period=yesterday").expect(400)
  })

  it("S-045 tổng quan đơn shop trong kỳ và việc cần làm", async () => {
    const res = await get("analytics/overview").expect(200)
    const body = SellerAnalyticsGetOverviewResponse.parse(res.body)
    expect(Date.parse(body.to) - Date.parse(body.from)).toBe(30 * DAY)
    expect(body.previousTo).toBe(body.from)
    expect(body).toMatchObject({
      totalOrders: 6,
      previousTotalOrders: 1,
      byStatus: {
        ChoXacNhan: 2,
        DangChuanBi: 0,
        DangGiao: 0,
        DaGiao: 0,
        DaNhan: 1,
        DaHuy: 1,
        DangHoanHang: 1,
        DaHoanTien: 1,
      },
      todo: {
        pendingConfirmation: 1,
        preparing: 0,
        pendingReturns: 1,
        unansweredReviews: 2,
        unreadConversations: 1,
      },
    })
    const week = await get("analytics/overview?period=last7Days").expect(200)
    expect(week.body.totalOrders).toBe(5)
    expect(week.body.previousTotalOrders).toBe(1)
  })

  it("S-046 doanh thu gộp không gồm phí giao, thực nhận đã trừ phí sàn và tiền tạm giữ", async () => {
    const res = await get("analytics/finance").expect(200)
    const body = SellerAnalyticsGetFinanceResponse.parse(res.body)
    expect(body.current).toEqual({
      grossRevenue: "230000",
      netReceived: "160000",
      settledOrders: 1,
    })
    expect(body.previous).toEqual({
      grossRevenue: "40000",
      netReceived: "40000",
      settledOrders: 1,
    })
    expect(body.held).toMatchObject({ amount: "50000", orderCount: 1 })

    // Hoàn tiền vượt doanh thu trong kỳ ngắn cho số âm.
    const from = encodeURIComponent(ago(5).toISOString())
    const to = encodeURIComponent(ago(3.5).toISOString())
    const window = await get(`analytics/finance?from=${from}&to=${to}`).expect(
      200
    )
    expect(window.body.current.grossRevenue).toBe("-70000")
  })

  it("S-047 tỷ lệ giao, hủy và hoàn theo kỳ và kỳ trước", async () => {
    const res = await get("analytics/operations").expect(200)
    const body = SellerAnalyticsGetOperationsResponse.parse(res.body)
    expect(body.current).toEqual({
      totalOrders: 6,
      deliveredOrders: 3,
      cancelledOrders: 1,
      returnRequestedOrders: 2,
      deliveredRate: 0.5,
      cancelRate: 1 / 6,
      returnRate: 2 / 3,
    })
    expect(body.previous).toEqual({
      totalOrders: 1,
      deliveredOrders: 1,
      cancelledOrders: 0,
      returnRequestedOrders: 0,
      deliveredRate: 1,
      cancelRate: 0,
      returnRate: 0,
    })
    const empty = await get("analytics/operations", SELLER, 12n).expect(200)
    expect(empty.body.current).toMatchObject({
      totalOrders: 0,
      deliveredRate: null,
      cancelRate: null,
      returnRate: null,
    })
  })

  it("S-048 doanh thu và số đơn theo ngày Asia/Ho_Chi_Minh", async () => {
    const res = await get("analytics/growth").expect(200)
    const body = SellerAnalyticsGetGrowthResponse.parse(res.body)
    expect(body.points.length).toBeGreaterThanOrEqual(30)
    expect(body.points.length).toBeLessThanOrEqual(31)
    expect(body.totalRevenue).toBe("230000")
    expect(body.totalOrders).toBe(6)
    expect(body.previousTotalRevenue).toBe("40000")
    expect(body.previousTotalOrders).toBe(1)
    expect(
      body.points.reduce((sum, point) => sum + BigInt(point.revenue), 0n)
    ).toBe(230000n)
    const vnDate = (at: Date) =>
      new Date(at.getTime() + 7 * HOUR).toISOString().slice(0, 10)
    const point = (days: number) =>
      body.points.find((item) => item.date === vnDate(ago(days)))!
    expect(point(10).revenue).toBe("70000")
    expect(point(4).revenue).toBe("-70000")
    expect(point(1).orders).toBe(2)
    expect(body.points.map((item) => item.date)).toEqual(
      [...body.points.map((item) => item.date)].sort()
    )
  })

  it("S-050 top sản phẩm theo doanh thu, sản phẩm đã xóa dùng tên snapshot", async () => {
    const res = await get("analytics/top-products").expect(200)
    const body = SellerAnalyticsGetTopProductsResponse.parse(res.body)
    expect(body.items).toEqual([
      {
        productId: "100",
        name: "Bàn gỗ",
        imageUrl: "/p/100.jpg",
        unitsSold: 3,
        revenue: "250000",
      },
      {
        productId: "103",
        name: "Ghế snapshot",
        imageUrl: null,
        unitsSold: 1,
        revenue: "50000",
      },
    ])
  })

  it("S-062 hiệu quả voucher theo kỳ và số video ngắn", async () => {
    const res = await get("marketing/analytics").expect(200)
    const body = SellerMarketingAnalyticsGetMarketingResponse.parse(res.body)
    expect(body.vouchers).toEqual({
      usedOrders: 1,
      discountTotal: "20000",
      revenue: "180000",
      items: [
        {
          voucherId: "500",
          code: "GIAM10",
          name: "Giảm 10%",
          usedOrders: 1,
          discountTotal: "20000",
          revenue: "180000",
        },
      ],
    })
    expect(body.previousVouchers).toEqual({
      usedOrders: 1,
      discountTotal: "0",
      revenue: "40000",
    })
    expect(body.shortVideos).toEqual({ totalVideos: 2 })
  })

  it("S-051 xuất .xlsx trùng số liệu JSON", async () => {
    const res = await get("analytics/export")
      .buffer(true)
      .parse((response, done) => {
        const chunks: Buffer[] = []
        response.on("data", (chunk: Buffer) => chunks.push(chunk))
        response.on("end", () => done(null, Buffer.concat(chunks)))
      })
      .expect(200)
    expect(res.headers["content-type"]).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
    expect(res.headers["content-disposition"]).toMatch(
      /^attachment; filename="bao-cao-10-\d{8}-\d{8}\.xlsx"$/
    )
    const files = unzip(res.body as Buffer)
    const workbook = files.get("xl/workbook.xml")!
    for (const name of [
      "Tổng quan",
      "Tài chính",
      "Vận hành",
      "Tăng trưởng",
      "Top sản phẩm",
    ])
      expect(workbook).toContain(`name="${name}"`)
    expect(files.get("xl/worksheets/sheet2.xml")).toContain(
      '<c r="B2"><v>230000</v></c>'
    )
    expect(files.get("xl/worksheets/sheet5.xml")).toContain("Ghế snapshot")

    const custom = await get(
      `analytics/export?from=${encodeURIComponent("2026-11-01T00:00:00+07:00")}&to=${encodeURIComponent("2026-11-08T00:00:00+07:00")}`
    ).expect(200)
    expect(custom.headers["content-disposition"]).toBe(
      'attachment; filename="bao-cao-10-20261101-20261107.xlsx"'
    )
  })

  it("không trộn dữ liệu gian hàng khác của cùng người bán", async () => {
    const res = await get("analytics/finance", SELLER, 11n).expect(200)
    expect(res.body.current).toEqual({
      grossRevenue: "999",
      netReceived: "999",
      settledOrders: 1,
    })
    expect(res.body.held).toMatchObject({ amount: "0", orderCount: 0 })
    const overview = await get("analytics/overview", SELLER, 11n).expect(200)
    expect(overview.body.todo).toMatchObject({
      unansweredReviews: 1,
      unreadConversations: 1,
    })
  })
})
