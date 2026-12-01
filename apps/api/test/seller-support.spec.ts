import {
  SellerSupportCasesGetSellerCaseResponse,
  SellerSupportCasesListSellerCasesResponse,
} from "../../../packages/api-contract/src/generated/shop.js"
import { SellerSupportController } from "../src/modules/seller-support/seller-support.controller.js"
import { SellerSupportService } from "../src/modules/seller-support/seller-support.service.js"
import { Table, type Row } from "./in-memory-prisma.js"
import {
  BUYER,
  SELLER_A,
  createSellerApp,
  ownerStores,
  storeRow,
  type TestApp,
} from "./seller-engagement-app.js"

const T0 = new Date("2026-11-20T08:00:00.000Z")
const T1 = new Date("2026-11-21T08:00:00.000Z")
const T2 = new Date("2026-11-22T08:00:00.000Z")
const T3 = new Date("2026-11-23T08:00:00.000Z")

const dispute = (order: bigint, store: bigint, at: Date, extra: Row = {}) => ({
  idDonHang: order,
  idCuaHang: store,
  trangThaiTranhChap: "ChoXuLy",
  ketQua: null as string | null,
  lyDoPhanQuyet: null as string | null,
  thoiGianMo: at,
  thoiDiemPhanXu: null as Date | null,
  updatedAt: at,
  ...extra,
})
const evidence = (
  id: bigint,
  order: bigint,
  store: bigint,
  benGui: string,
  nguon: string,
  urls: string[],
  at: Date,
  ghiChu: string | null = null
) => ({
  idBangChung: id,
  idDonHang: order,
  idCuaHang: store,
  idNguoiGui: benGui === "CuaHang" ? SELLER_A : BUYER,
  benGui,
  nguon,
  ghiChu,
  urls,
  thoiGianGui: at,
})

describe("Seller return disputes HTTP (S-043, S-044)", () => {
  let t: TestApp
  let disputes: Table<ReturnType<typeof dispute>>
  let proofs: Table<ReturnType<typeof evidence>>
  let staff: Table<Row>
  const reset = () => {
    disputes = new Table([
      dispute(5n, 10n, T1),
      dispute(6n, 10n, T1, {
        trangThaiTranhChap: "DaPhanQuyet",
        ketQua: "NguoiBanThang",
        lyDoPhanQuyet: "Hàng đúng mô tả",
        thoiDiemPhanXu: T3,
      }),
      dispute(7n, 10n, T0),
      dispute(8n, 20n, T2),
    ])
    proofs = new Table([
      evidence(1n, 5n, 10n, "NguoiMua", "TaoHoSo", ["/a.jpg", "/b.jpg"], T0),
      evidence(2n, 5n, 10n, "CuaHang", "TuChoi", ["/c.jpg"], T1),
      evidence(3n, 5n, 10n, "NhanVien", "BoSung", [], T2, "Gửi thêm ảnh"),
      evidence(4n, 8n, 20n, "NguoiMua", "TaoHoSo", ["/x.jpg"], T0),
    ])
    staff = new Table<Row>([
      {
        idLichSuXuLy: 1n,
        idDonHang: 6n,
        idCuaHang: 10n,
        idNhanVien: 99n,
        hanhDong: "NguoiBanThang",
        ghiChu: "Hàng đúng mô tả",
        thoiGian: T3,
      },
    ])
  }
  reset()

  beforeAll(async () => {
    t = await createSellerApp(
      [SellerSupportController],
      [SellerSupportService],
      {
        get cuaHang() {
          return new Table(ownerStores().map((store) => storeRow(store)))
        },
        get tranhChap() {
          return new Table(disputes.rows, {
            view: (row) => ({
              hoanHang: {
                lyDoHoan: `Lý do ${row.idDonHang}`,
                bangChung: null,
                lyDoTuChoi: row.idDonHang === 7n ? null : "Hàng đã dùng",
                thoiGianTuChoi: row.thoiGianMo,
                thoiGianGui: T0,
                donHangRieng: {
                  maDonHangRieng: `DH${row.idDonHang}`,
                  cuaHang: { tenShop: "Gỗ Việt", maShop: "CH10" },
                  donHang: {
                    maDonHang: null,
                    nguoiMua: { nguoiDung: { hoTen: "Nguyễn Văn An" } },
                  },
                },
              },
            }),
          })
        },
        get bangChungHoSo() {
          return proofs
        },
        get lichSuXuLy() {
          return staff
        },
      }
    )
  })
  beforeEach(reset)
  afterAll(async () => t?.app.close())

  const base = "/seller/stores/10/cases"
  const ids = (body: { items: { caseId: string }[] }) =>
    body.items.map((item) => item.caseId)

  it("rejects anonymous callers, buyers and stores of other sellers", async () => {
    await t
      .anonymous()
      .get("/api/v1" + base)
      .expect(401)
    await t.as("buyer").get(base).expect(403)
    await t.as("b").get(base).expect(404)
    await t
      .as("b")
      .get(base + "/dispute:5:10")
      .expect(404)
    await t
      .as("b")
      .post(base + "/dispute:5:10/evidence", { note: "Bổ sung" })
      .expect(404)
    expect(proofs.writes).toBe(0)
  })

  it("lists only disputes of the store with status filter and cursor", async () => {
    const all = await t.as("a").get(base).expect(200)
    expect(
      SellerSupportCasesListSellerCasesResponse.safeParse(all.body).success
    ).toBe(true)
    expect(ids(all.body)).toEqual([
      "dispute:6:10",
      "dispute:5:10",
      "dispute:7:10",
    ])
    expect(all.body.total).toBe(3)
    expect(all.body.items[0]).toMatchObject({
      status: "DaXuLy",
      buyerName: "Nguyễn Văn An",
      subject: { orderId: "6", orderCode: "DH6", storeId: "10" },
      closedAt: T3.toISOString(),
    })
    const open = await t
      .as("a")
      .get(base + "?status=ChoXuLy")
      .expect(200)
    expect(ids(open.body)).toEqual(["dispute:5:10", "dispute:7:10"])
    expect(open.body.total).toBe(2)
    const first = await t
      .as("a")
      .get(base + "?limit=1")
      .expect(200)
    const next = await t
      .as("a")
      .get(
        base + "?limit=1&cursor=" + encodeURIComponent(first.body.nextCursor)
      )
      .expect(200)
    expect(ids(next.body)).toEqual(["dispute:5:10"])
    await t
      .as("a")
      .get(base + "?status=Mo")
      .expect(400)
    await t
      .as("a")
      .get(
        base +
          "?cursor=" +
          encodeURIComponent("2026-11-21T08:00:00.000Z|report:1")
      )
      .expect(400)
  })

  it("shows both sides' evidence, outcome and participant history", async () => {
    const open = await t
      .as("a")
      .get(base + "/dispute:5:10")
      .expect(200)
    expect(
      SellerSupportCasesGetSellerCaseResponse.safeParse(open.body).success
    ).toBe(true)
    expect(open.body).toMatchObject({
      returnReason: "Lý do 5",
      canAddEvidence: true,
      outcome: null,
      resolutionReason: null,
    })
    expect(open.body.evidence).toEqual([
      expect.objectContaining({
        submittedBy: "NguoiMua",
        urls: ["/a.jpg", "/b.jpg"],
      }),
      expect.objectContaining({
        submittedBy: "CuaHang",
        note: "Hàng đã dùng",
        urls: ["/c.jpg"],
      }),
      expect.objectContaining({
        submittedBy: "NhanVien",
        note: "Gửi thêm ảnh",
      }),
    ])
    expect(
      open.body.history.map((item: { action: string }) => item.action)
    ).toEqual(["Tao", "YeuCauBoSung"])

    const closed = await t
      .as("a")
      .get(base + "/dispute:6:10")
      .expect(200)
    expect(closed.body).toMatchObject({
      status: "DaXuLy",
      canAddEvidence: false,
      outcome: "NguoiBanThang",
      resolutionReason: "Hàng đúng mô tả",
    })
    // Shop từ chối không kèm URL: lý do từ chối vẫn hiển thị như mục bằng chứng của shop.
    expect(closed.body.evidence).toEqual([
      expect.objectContaining({ submittedBy: "CuaHang", note: "Hàng đã dùng" }),
    ])
    expect(
      closed.body.history.map((item: { action: string }) => item.action)
    ).toEqual(["Tao", "KetLuan"])
    expect(JSON.stringify(closed.body)).not.toContain("99")

    await t
      .as("a")
      .get(base + "/dispute:8:20")
      .expect(404)
    await t
      .as("a")
      .get(base + "/dispute:9:10")
      .expect(404)
    await t
      .as("a")
      .get(base + "/complaint:1")
      .expect(400)
  })

  it("adds seller evidence while open and enforces the 6-URL case limit", async () => {
    const added = await t
      .as("a")
      .post(base + "/dispute:5:10/evidence", {
        note: "  Ảnh niêm phong  ",
        evidenceUrls: ["https://cdn.example.test/d.jpg", "/e.jpg"],
      })
      .expect(201)
    expect(added.body).toMatchObject({
      submittedBy: "CuaHang",
      note: "Ảnh niêm phong",
      urls: ["https://cdn.example.test/d.jpg", "/e.jpg"],
    })
    expect(proofs.rows.at(-1)).toMatchObject({
      idNguoiGui: SELLER_A,
      benGui: "CuaHang",
      nguon: "BoSung",
    })
    const over = await t
      .as("a")
      .post(base + "/dispute:5:10/evidence", {
        evidenceUrls: ["/f.jpg", "/g.jpg"],
      })
      .expect(409)
    expect(over.body.error.code).toBe("EVIDENCE_LIMIT_EXCEEDED")
    await t
      .as("a")
      .post(base + "/dispute:5:10/evidence", { evidenceUrls: ["/f.jpg"] })
      .expect(201)
    const history = await t
      .as("a")
      .get(base + "/dispute:5:10")
      .expect(200)
    expect(
      history.body.history.map((item: { action: string }) => item.action)
    ).toEqual(["Tao", "YeuCauBoSung", "BoSung", "BoSung"])
  })

  it("rejects evidence for closed, foreign or invalid input without writing", async () => {
    const before = proofs.rows.length
    const closed = await t
      .as("a")
      .post(base + "/dispute:6:10/evidence", { note: "Muộn" })
      .expect(409)
    expect(closed.body.error.code).toBe("CASE_CLOSED")
    await t
      .as("a")
      .post(base + "/dispute:8:20/evidence", { note: "X" })
      .expect(404)
    await t
      .as("a")
      .post(base + "/dispute:5:10/evidence", {})
      .expect(400)
    await t
      .as("a")
      .post(base + "/dispute:5:10/evidence", { evidenceUrls: [] })
      .expect(400)
    await t
      .as("a")
      .post(base + "/dispute:5:10/evidence", {
        evidenceUrls: ["http://x.test/a"],
      })
      .expect(400)
    await t
      .as("a")
      .post(base + "/dispute:5:10/evidence", { note: "X", extra: 1 })
      .expect(400)
    expect(proofs.rows.length).toBe(before)
  })
})
