import "reflect-metadata"
import { ConfigService } from "@nestjs/config"
import type { INestApplication } from "@nestjs/common"
import { Test } from "@nestjs/testing"
import request from "supertest"
import {
  ShopSupportCasesGetSupportCaseResponse,
  ShopSupportCasesListSupportCasesResponse,
} from "../../../packages/api-contract/src/generated/shop.js"
import { ApiExceptionFilter } from "../src/common/filters/api-exception.filter.js"
import { PrismaService } from "../src/infrastructure/database/prisma.service.js"
import { RedisService } from "../src/infrastructure/redis/redis.service.js"
import { AccessTokenGuard } from "../src/modules/auth/access-token.guard.js"
import { JwtService } from "../src/modules/auth/jwt.service.js"
import {
  exceedsEvidenceLimit,
  participantHistory,
} from "../src/modules/shop-support/participant-history.js"
import {
  ShopSupportCasesController,
  ShopSupportSubmissionsController,
} from "../src/modules/shop-support/shop-support.controller.js"
import { ShopSupportService } from "../src/modules/shop-support/shop-support.service.js"
import { Table, type Row } from "./in-memory-prisma.js"
import { mediaProviders } from "./media-test.js"

const T1 = new Date("2026-11-20T08:00:00.000Z")
const T2 = new Date("2026-11-25T08:00:00.000Z")
const later = (date: Date, hours: number) =>
  new Date(date.getTime() + hours * 60 * 60 * 1000)
const stores = [
  {
    idCuaHang: 10n,
    maShop: "CH10",
    tenShop: "Gỗ Việt",
    trangThai: "HoatDong",
    trangThaiXacMinh: "DaXacMinh",
  },
  {
    idCuaHang: 13n,
    maShop: "CH13",
    tenShop: "Tạm đóng",
    trangThai: "TamDong",
    trangThaiXacMinh: "DaXacMinh",
  },
]
const storeOf = (id: unknown) => stores.find((row) => row.idCuaHang === id)
const products = [
  { idSanPham: 100n, idCuaHang: 10n, tenSanPham: "Ghế gỗ", maSanPham: "SP100" },
  { idSanPham: 102n, idCuaHang: 13n, tenSanPham: "Bàn ẩn", maSanPham: "SP102" },
].map((row) => ({
  ...row,
  trangThai: "Hien",
  moderationStatus: "DaDuyet",
  deletedAt: null,
}))
const orders = [
  { idDonHang: 500n, idNguoiMua: 2n, maDonHang: "DH500" },
  { idDonHang: 600n, idNguoiMua: 3n, maDonHang: "DH600" },
  { idDonHang: 700n, idNguoiMua: 2n, maDonHang: "DH700" },
  { idDonHang: 800n, idNguoiMua: 3n, maDonHang: "DH800" },
]
const shopOrders = [
  { idDonHang: 500n, idCuaHang: 10n, maDonHangRieng: "DHS500" },
  { idDonHang: 700n, idCuaHang: 10n, maDonHangRieng: "DHS700" },
  { idDonHang: 800n, idCuaHang: 10n, maDonHangRieng: null },
]
const shopOrderView = (idDonHang: unknown, idCuaHang: unknown) => {
  const row = shopOrders.find(
    (item) => item.idDonHang === idDonHang && item.idCuaHang === idCuaHang
  )
  return row
    ? {
        ...row,
        cuaHang: storeOf(row.idCuaHang),
        donHang: orders.find((item) => item.idDonHang === row.idDonHang),
      }
    : null
}

describe("Shop support HTTP (C-055–C-058)", () => {
  let app: INestApplication
  const tokens: Record<string, string> = {}
  let complaints: Table<Row>
  let reports: Table<Row>
  let disputes: Table<Row>
  let evidence: Table<Row>
  let history: Table<Row>
  const reset = () => {
    complaints = new Table<Row>(
      [
        {
          idKhieuNai: 11n,
          idNguoiGui: 2n,
          idDonHang: 500n,
          idCuaHang: 10n,
          noiDung: "Giao thiếu hàng",
          bangChung: null,
          trangThai: "ChoXuLy",
          ketQua: null,
          lyDoXuLy: null,
          thoiGianGui: T2,
          thoiGianDong: null,
        },
        {
          idKhieuNai: 12n,
          idNguoiGui: 3n,
          idDonHang: 600n,
          idCuaHang: null,
          noiDung: "Của B",
          bangChung: null,
          trangThai: "ChoXuLy",
          ketQua: null,
          lyDoXuLy: null,
          thoiGianGui: T2,
          thoiGianDong: null,
        },
      ],
      {
        key: ["idKhieuNai"],
        view: (row) => ({
          donHang:
            orders.find((item) => item.idDonHang === row.idDonHang) ?? null,
          donHangRieng: shopOrderView(row.idDonHang, row.idCuaHang),
        }),
      }
    )
    reports = new Table<Row>(
      [
        {
          idBaoCao: 21n,
          maBaoCao: "BC21",
          idNguoiMua: 2n,
          idSanPham: 100n,
          lyDo: "HangGia",
          moTa: "Nghi hàng giả",
          bangChung: null,
          trangThai: "DaKetLuan",
          ketQua: "ViPham",
          thoiGianGui: T1,
          thoiGianDong: later(T1, 24),
        },
      ],
      {
        key: ["idBaoCao"],
        view: (row) => {
          const product = products.find(
            (item) => item.idSanPham === row.idSanPham
          )!
          return {
            sanPham: { ...product, cuaHang: storeOf(product.idCuaHang) },
          }
        },
      }
    )
    disputes = new Table<Row>(
      [
        {
          idDonHang: 700n,
          idCuaHang: 10n,
          maTranhChap: "TC700",
          trangThaiTranhChap: "ChoXuLy",
          ketQua: null,
          lyDoPhanQuyet: null,
          thoiGianMo: T2,
          thoiDiemPhanXu: null,
        },
        {
          idDonHang: 800n,
          idCuaHang: 10n,
          maTranhChap: "TC800",
          trangThaiTranhChap: "ChoXuLy",
          ketQua: null,
          lyDoPhanQuyet: null,
          thoiGianMo: T2,
          thoiDiemPhanXu: null,
        },
      ],
      {
        view: (row) => ({
          hoanHang: {
            lyDoHoan: "Hàng lỗi",
            moTa: "Chân ghế gãy",
            bangChung: null,
            donHangRieng: shopOrderView(row.idDonHang, row.idCuaHang),
          },
        }),
      }
    )
    evidence = new Table<Row>([
      {
        idBangChung: 1n,
        idDonHang: 700n,
        idCuaHang: 10n,
        idNguoiGui: 2n,
        benGui: "NguoiMua",
        nguon: "TaoHoSo",
        ghiChu: null,
        urls: ["/e/1.jpg", "/e/2.jpg", "/e/3.jpg"],
        thoiGianGui: T2,
      },
      {
        idBangChung: 2n,
        idDonHang: 700n,
        idCuaHang: 10n,
        idNguoiGui: 70n,
        benGui: "CuaHang",
        nguon: "TuChoi",
        ghiChu: "Hàng nguyên vẹn khi giao",
        urls: ["/e/4.jpg", "/e/5.jpg"],
        thoiGianGui: later(T2, 1),
      },
    ])
    history = new Table<Row>([
      {
        idLichSuXuLy: 1n,
        idBaoCao: 21n,
        idNhanVien: 99n,
        hanhDong: "ViPham",
        ghiChu: "Đã xác minh hàng giả",
        thoiGian: later(T1, 24),
      },
      {
        idLichSuXuLy: 2n,
        idDonHang: 700n,
        idCuaHang: 10n,
        idNhanVien: 99n,
        hanhDong: "PhanCong",
        ghiChu: "Ghi chú nội bộ",
        thoiGian: later(T2, 2),
      },
    ])
  }
  reset()
  const db = {
    nguoiDung: {
      findUnique: async ({ where }: { where: { idNguoiDung: bigint } }) => ({
        trangThai: "HoatDong",
        authVersion: 0,
        vaiTro: where.idNguoiDung === 70n ? "NguoiBan" : "NguoiMua",
      }),
    },
    get khieuNai() {
      return complaints
    },
    get baoCao() {
      return reports
    },
    get tranhChap() {
      return disputes
    },
    get bangChungHoSo() {
      return evidence
    },
    get lichSuXuLy() {
      return history
    },
    sanPham: new Table<Row>(products, {
      view: (row) => ({ cuaHang: storeOf(row.idCuaHang) }),
    }),
    donHang: new Table<Row>(orders),
    donHangRieng: new Table<Row>(shopOrders, {
      view: (row) => ({
        donHang: orders.find((item) => item.idDonHang === row.idDonHang),
      }),
    }),
    $transaction: async (work: (tx: unknown) => Promise<unknown>) => work(db),
  }

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [
        ShopSupportSubmissionsController,
        ShopSupportCasesController,
      ],
      providers: [
        ...mediaProviders(),
        ShopSupportService,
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
    for (const [name, id, role] of [
      ["a", "2", "NguoiMua"],
      ["b", "3", "NguoiMua"],
      ["seller", "70", "NguoiBan"],
    ] as const)
      tokens[name] = await jwt.signAccessToken({
        id,
        role,
        name,
        email: `${name}@example.test`,
      })
  })
  beforeEach(reset)
  afterAll(async () => {
    await app?.close()
  })

  const as = (who: string) => ({
    get: (path: string, query: Record<string, string> = {}) =>
      request(app.getHttpServer())
        .get("/api/v1" + path)
        .query(query)
        .auth(tokens[who]!, { type: "bearer" }),
    post: (path: string, body: object) =>
      request(app.getHttpServer())
        .post("/api/v1" + path)
        .auth(tokens[who]!, { type: "bearer" })
        .send(body),
  })
  const caseIds = (body: { items: { caseId: string }[] }) =>
    body.items.map((item) => item.caseId)
  const writes = () =>
    complaints.writes + reports.writes + disputes.writes + evidence.writes

  it("rejects anonymous callers and sellers", async () => {
    await request(app.getHttpServer()).get("/api/v1/support/cases").expect(401)
    await as("seller").get("/support/cases").expect(403)
    await as("seller")
      .post("/reports", {
        productId: "100",
        reason: "HangGia",
        description: "x",
      })
      .expect(403)
    expect(writes()).toBe(0)
  })

  it("lists only the buyer's complaints, reports and disputes newest first with filters and cursor", async () => {
    const all = await as("a").get("/support/cases").expect(200)
    expect(
      ShopSupportCasesListSupportCasesResponse.safeParse(all.body).success
    ).toBe(true)
    expect(caseIds(all.body)).toEqual([
      "dispute:700:10",
      "complaint:11",
      "report:21",
    ])
    expect(all.body.total).toBe(3)
    expect(all.body.items[2]).toMatchObject({
      status: "DaXuLy",
      subject: {
        productId: "100",
        productName: "Ghế gỗ",
        storeName: "Gỗ Việt",
      },
    })
    expect(all.body.items[1].subject).toMatchObject({
      orderId: "500",
      orderCode: "DHS500",
      storeId: "10",
      storeCode: "CH10",
      productCode: null,
    })
    expect(
      all.body.items.map((item: { caseCode: string }) => item.caseCode)
    ).toEqual(["TC700", "DHS500-1", "BC21"])
    expect(all.body.items[2].subject).toMatchObject({
      storeCode: "CH10",
      productCode: "SP100",
    })
    expect(all.body.items[0].subject).toMatchObject({
      storeCode: "CH10",
      productCode: null,
    })
    const reportsOnly = await as("a")
      .get("/support/cases", { kind: "report" })
      .expect(200)
    expect(caseIds(reportsOnly.body)).toEqual(["report:21"])
    expect(reportsOnly.body.total).toBe(1)
    const closed = await as("a")
      .get("/support/cases", { status: "DaXuLy" })
      .expect(200)
    expect(caseIds(closed.body)).toEqual(["report:21"])
    let cursor: string | null = null
    const seen: string[] = []
    do {
      const page: {
        body: { items: { caseId: string }[]; nextCursor: string | null }
      } = await as("a")
        .get("/support/cases", { limit: "1", ...(cursor ? { cursor } : {}) })
        .expect(200)
      seen.push(...caseIds(page.body))
      cursor = page.body.nextCursor
    } while (cursor)
    expect(seen).toEqual(["dispute:700:10", "complaint:11", "report:21"])
    const b = await as("b").get("/support/cases").expect(200)
    expect(caseIds(b.body)).toEqual(["dispute:800:10", "complaint:12"])
    await as("a").get("/support/cases", { kind: "store" }).expect(400)
    await as("a").get("/support/cases", { limit: "51" }).expect(400)
  })

  it("shows participant-visible detail, evidence, outcome and history", async () => {
    const report = await as("a").get("/support/cases/report:21").expect(200)
    expect(
      ShopSupportCasesGetSupportCaseResponse.safeParse(report.body).success
    ).toBe(true)
    expect(report.body).toMatchObject({
      status: "DaXuLy",
      reportReason: "HangGia",
      content: "Nghi hàng giả",
      canAddEvidence: false,
      outcome: "ViPham",
      resolutionReason: "Đã xác minh hàng giả",
      history: [
        { action: "Tao", note: null },
        { action: "KetLuan", note: "Đã xác minh hàng giả" },
      ],
    })
    const dispute = await as("a")
      .get("/support/cases/dispute:700:10")
      .expect(200)
    expect(dispute.body).toMatchObject({
      kind: "dispute",
      content: "Hàng lỗi\nChân ghế gãy",
      canAddEvidence: true,
      outcome: null,
      resolutionReason: null,
      evidence: [
        { submittedBy: "NguoiMua", urls: ["/e/1.jpg", "/e/2.jpg", "/e/3.jpg"] },
        { submittedBy: "CuaHang", note: "Hàng nguyên vẹn khi giao" },
      ],
      history: [
        { action: "Tao", note: null },
        { action: "PhanCong", note: null },
      ],
    })
    const text = JSON.stringify(dispute.body) + JSON.stringify(report.body)
    expect(text).not.toContain("nội bộ")
    expect(text).not.toContain("99")
  })

  it("hides other buyers' cases and rejects malformed IDs", async () => {
    await as("a").get("/support/cases/complaint:12").expect(404)
    await as("a").get("/support/cases/dispute:800:10").expect(404)
    await as("a").get("/support/cases/complaint:999").expect(404)
    await as("a").get("/support/cases/store:1").expect(400)
    await as("a")
      .get("/support/cases/complaint:9223372036854775808")
      .expect(400)
  })

  it("creates a product report with evidence and rejects duplicates or hidden products", async () => {
    const created = await as("a")
      .post("/reports", {
        productId: "100",
        reason: "MoTaSai",
        description: "  Sai kích thước  ",
        evidenceUrls: ["https://cdn.example.test/a.jpg"],
      })
      .expect(201)
    expect(
      ShopSupportCasesGetSupportCaseResponse.safeParse(created.body).success
    ).toBe(true)
    expect(created.body.caseCode).toMatch(/^BC[A-Z0-9]{1,18}$/)
    expect(reports.rows.at(-1)?.maBaoCao).toBe(created.body.caseCode)
    expect(
      (await as("a").get("/support/cases/by-code/" + created.body.caseCode))
        .body.caseId
    ).toBe(created.body.caseId)
    expect(created.body).toMatchObject({
      kind: "report",
      status: "ChoXuLy",
      reportReason: "MoTaSai",
      content: "Sai kích thước",
      canAddEvidence: true,
      subject: { productId: "100" },
      evidence: [
        { submittedBy: "NguoiMua", urls: ["https://cdn.example.test/a.jpg"] },
      ],
      history: [{ action: "Tao" }],
    })
    const duplicate = await as("a")
      .post("/reports", {
        productId: "100",
        reason: "HangGia",
        description: "Lần hai",
      })
      .expect(409)
    expect(duplicate.body.error.code).toBe("REPORT_ALREADY_OPEN")
    await as("a")
      .post("/reports", {
        productId: "102",
        reason: "HangGia",
        description: "Ẩn",
      })
      .expect(404)
    await as("a")
      .post("/reports", {
        targetType: "store",
        targetId: "10",
        reason: "HangGia",
        description: "Báo cáo shop",
      })
      .expect(400)
    await as("a")
      .post("/reports", {
        productId: "100",
        reason: "HangGia",
        description: "x",
        evidenceUrls: Array(7).fill("/e/x.jpg"),
      })
      .expect(400)
    expect(reports.rows).toHaveLength(2)
  })

  it("creates complaints only for the buyer's own order and shop order", async () => {
    const created = await as("a")
      .post("/complaints", {
        orderId: "500",
        storeId: "10",
        content: "Thiếu ốc vít",
      })
      .expect(201)
    expect(created.body).toMatchObject({
      kind: "complaint",
      status: "ChoXuLy",
      content: "Thiếu ốc vít",
      subject: { orderId: "500", orderCode: "DHS500", storeName: "Gỗ Việt" },
      evidence: [],
    })
    const whole = await as("a")
      .post("/complaints", { orderId: "700", content: "Cả đơn" })
      .expect(201)
    expect(whole.body.subject).toMatchObject({
      orderCode: "DH700",
      storeId: null,
    })
    const before = complaints.rows.length
    await as("a")
      .post("/complaints", { orderId: "600", content: "Không phải của tôi" })
      .expect(404)
    await as("a")
      .post("/complaints", {
        orderId: "500",
        storeId: "11",
        content: "Sai shop",
      })
      .expect(404)
    await as("a")
      .post("/complaints", { orderId: "500", content: "  " })
      .expect(400)
    expect(complaints.rows.length).toBe(before)
  })

  it("tra hồ sơ theo mã công khai chỉ trong phạm vi người mua gửi", async () => {
    const byCode = (who: string, code: string) =>
      as(who).get("/support/cases/by-code/" + code)
    for (const [code, caseId] of [
      ["BC21", "report:21"],
      ["bc21", "report:21"],
      ["TC700", "dispute:700:10"],
      ["DHS500-1", "complaint:11"],
      ["dhs500-1", "complaint:11"],
    ] as const) {
      const { body } = await byCode("a", code).expect(200)
      expect(
        ShopSupportCasesGetSupportCaseResponse.safeParse(body).success
      ).toBe(true)
      expect(body).toEqual(
        (
          await as("a")
            .get("/support/cases/" + caseId)
            .expect(200)
        ).body
      )
    }
    // Hồ sơ của người mua khác, thứ tự không tồn tại hoặc mã đơn sai gốc đều 404.
    for (const code of ["TC800", "DH600-1", "DHS500-2", "DH500-1", "XX1"])
      expect((await byCode("a", code).expect(404)).body.error.code).toBe(
        "NOT_FOUND"
      )
    await byCode("b", "BC21").expect(404)
    expect((await byCode("b", "DH600-1").expect(200)).body.caseId).toBe(
      "complaint:12"
    )
    for (const code of ["DHS500-0", "DHS500-10000", "BC_21", "A".repeat(21)])
      await byCode("a", code).expect(400)
  })

  it("đánh số khiếu nại theo từng đơn của người mua, theo thời điểm gửi", async () => {
    const second = await as("a")
      .post("/complaints", { orderId: "500", storeId: "10", content: "Lần 2" })
      .expect(201)
    expect(second.body.caseCode).toBe("DHS500-2")
    const whole = await as("a")
      .post("/complaints", { orderId: "500", content: "Cả đơn" })
      .expect(201)
    expect(whole.body.caseCode).toBe("DH500-1")
    expect(
      (await as("a").get("/support/cases/by-code/DHS500-2").expect(200)).body
        .caseId
    ).toBe(second.body.caseId)
    expect(
      (await as("a").get("/support/cases/by-code/DH500-1").expect(200)).body
        .caseId
    ).toBe(whole.body.caseId)
    // Khiếu nại cũ giữ mã khi có khiếu nại mới.
    expect(
      (await as("a").get("/support/cases/complaint:11").expect(200)).body
        .caseCode
    ).toBe("DHS500-1")
  })

  it("adds evidence while the case is open and enforces six URLs per case", async () => {
    const added = await as("a")
      .post("/support/cases/dispute:700:10/evidence", {
        evidenceUrls: ["/e/6.jpg"],
      })
      .expect(201)
    expect(added.body).toMatchObject({
      submittedBy: "NguoiMua",
      note: null,
      urls: ["/e/6.jpg"],
    })
    const limit = await as("a")
      .post("/support/cases/dispute:700:10/evidence", {
        evidenceUrls: ["/e/7.jpg"],
      })
      .expect(409)
    expect(limit.body.error.code).toBe("EVIDENCE_LIMIT_EXCEEDED")
    await as("a")
      .post("/support/cases/dispute:700:10/evidence", { note: "Bổ sung mô tả" })
      .expect(201)
    const detail = await as("a")
      .get("/support/cases/dispute:700:10")
      .expect(200)
    expect(
      detail.body.history.map((item: { action: string }) => item.action)
    ).toEqual(["Tao", "PhanCong", "BoSung", "BoSung"])

    const closed = await as("a")
      .post("/support/cases/report:21/evidence", { note: "Muộn" })
      .expect(409)
    expect(closed.body.error.code).toBe("CASE_CLOSED")
    const before = evidence.rows.length
    await as("a")
      .post("/support/cases/complaint:12/evidence", { note: "Chen" })
      .expect(404)
    await as("a").post("/support/cases/complaint:11/evidence", {}).expect(400)
    await as("a")
      .post("/support/cases/complaint:11/evidence", { evidenceUrls: [] })
      .expect(400)
    await as("a")
      .post("/support/cases/complaint:11/evidence", {
        evidenceUrls: ["javascript:alert(1)"],
      })
      .expect(400)
    expect(evidence.rows.length).toBe(before)
    expect(
      complaints.rows.find((row) => row.idKhieuNai === 12n)?.trangThai
    ).toBe("ChoXuLy")
  })
})

describe("participant history rules", () => {
  it("projects staff actions without internal notes and orders by time", () => {
    const at = (hour: number) => new Date(Date.UTC(2026, 10, 1, hour))
    expect(
      participantHistory(
        at(0),
        [
          {
            benGui: "NhanVien",
            nguon: "BoSung",
            ghiChu: "Gửi thêm ảnh",
            thoiGianGui: at(2),
          },
          {
            benGui: "NguoiMua",
            nguon: "TaoHoSo",
            ghiChu: null,
            thoiGianGui: at(0),
          },
        ],
        [
          { hanhDong: "Dong", ghiChu: "nội bộ", thoiGian: at(4) },
          { hanhDong: "ChapNhan", ghiChu: "Hoàn tiền", thoiGian: at(3) },
          { hanhDong: "LaHanhDongLa", ghiChu: "x", thoiGian: at(1) },
        ]
      )
    ).toEqual([
      { action: "Tao", note: null, createdAt: at(0).toISOString() },
      {
        action: "YeuCauBoSung",
        note: "Gửi thêm ảnh",
        createdAt: at(2).toISOString(),
      },
      { action: "KetLuan", note: "Hoàn tiền", createdAt: at(3).toISOString() },
      { action: "Dong", note: null, createdAt: at(4).toISOString() },
    ])
  })

  it("limits evidence to six URLs per case", () => {
    expect(exceedsEvidenceLimit(5, 1)).toBe(false)
    expect(exceedsEvidenceLimit(5, 2)).toBe(true)
  })
})
