import "reflect-metadata"
import type { INestApplication } from "@nestjs/common"
import request from "supertest"
import {
  SellerWalletGetSummaryResponse,
  SellerWalletListTransactionsResponse,
} from "../../../packages/api-contract/src/generated/shop.js"
import { SellerWalletController } from "../src/modules/seller-wallet/seller-wallet.controller.js"
import { SellerWalletService } from "../src/modules/seller-wallet/seller-wallet.service.js"
import { FakeDb } from "./shop-fake-db.js"
import { BUYER_A, DAY, SELLER, createShopApp, seed } from "./shop-test-app.js"

type Row = Record<string, unknown>

const OTHER_SELLER = 4n

describe("API Ví Anhà người bán (S-064)", () => {
  let app: INestApplication
  let fake: FakeDb
  const tokens = new Map<bigint, string>()
  const now = Date.now()

  beforeAll(async () => {
    fake = new FakeDb()
    const created = await createShopApp(
      fake,
      [SellerWalletController],
      [SellerWalletService]
    )
    app = created.app
    tokens.set(SELLER, await created.token(SELLER, "NguoiBan"))
    tokens.set(OTHER_SELLER, await created.token(OTHER_SELLER, "NguoiBan"))
    tokens.set(BUYER_A, await created.token(BUYER_A))
  })
  afterAll(async () => {
    await app?.close()
  })

  const order = (id: bigint, phuongThuc: string, trangThai: string) => ({
    idDonHang: id,
    maDonHang: `DH${id}`,
    idNguoiMua: BUYER_A,
    phuongThuc,
    trangThai,
    thoiGianDat: new Date(now - 5 * DAY),
  })
  const storeOrder = (
    id: bigint,
    store: bigint,
    trangThaiDon: string,
    phiVanChuyen = "30000"
  ) => ({
    idDonHang: id,
    idCuaHang: store,
    maDonHangRieng: `DS${id}-${store}`,
    trangThaiDon,
    phiVanChuyen,
  })
  const line = (
    id: bigint,
    store: bigint,
    soLuong: number,
    donGia: string,
    giamGiaPhanBo = "0"
  ) => ({
    idDonHang: id,
    idCuaHang: store,
    idBienThe: 1000n,
    tenSanPham: "Bàn gỗ",
    tenBienThe: "Nâu",
    soLuong,
    donGia,
    giamGiaPhanBo,
  })
  const payout = (
    id: bigint,
    user: bigint,
    order: bigint,
    store: bigint,
    soTien: string,
    daysAgo: number
  ) => ({
    idGiaoDich: id,
    maGiaoDich: `GD${id}`,
    idNguoiDung: user,
    idDonHang: order,
    idCuaHang: store,
    loai: "NhanTien",
    soTien,
    trangThai: "ThanhCong",
    thoiGian: new Date(now - daysAgo * DAY),
    thoiGianHoanTat: new Date(now - daysAgo * DAY),
    ghiChu: "Giải ngân đơn shop đã nhận",
  })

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
    fake.tables.donHang = [
      order(900n, "Vi", "ThanhCong"),
      order(901n, "COD", "Cho"),
      order(902n, "QR", "Cho"),
      order(903n, "Vi", "ThanhCong"),
      order(904n, "Vi", "ThanhCong"),
      order(905n, "QR", "ThanhCong"),
      order(906n, "Vi", "ThanhCong"),
    ]
    fake.tables.donHangRieng = [
      // Đã trả bằng ví, đang DaGiao: tạm giữ 2 × 100000 − 10000, không gồm phí giao.
      storeOrder(900n, 10n, "DaGiao"),
      // COD chưa giao: chưa thu tiền nên không tạm giữ.
      storeOrder(901n, 10n, "DangGiao"),
      // COD đã giao: tạm giữ 50000.
      storeOrder(901n, 11n, "DaGiao"),
      // QR chưa thanh toán.
      storeOrder(902n, 10n, "ChoXacNhan"),
      // Đã giải ngân.
      storeOrder(903n, 10n, "DaNhan"),
      // Đã hủy.
      storeOrder(904n, 10n, "DaHuy"),
      // Gian hàng của người bán khác.
      storeOrder(905n, 20n, "DaGiao"),
      storeOrder(906n, 11n, "DaNhan"),
    ]
    fake.tables.chiTietDonHang = [
      line(900n, 10n, 2, "100000", "10000"),
      line(901n, 10n, 1, "70000"),
      line(901n, 11n, 1, "50000"),
      line(902n, 10n, 1, "80000"),
      line(903n, 10n, 1, "60000"),
      line(904n, 10n, 1, "40000"),
      line(905n, 20n, 1, "90000"),
      line(906n, 11n, 1, "50000"),
    ]
    fake.tables.giaoDichVi = [
      payout(1n, SELLER, 903n, 10n, "57000", 3),
      payout(2n, SELLER, 906n, 11n, "48000", 1),
      payout(3n, OTHER_SELLER, 905n, 20n, "85000", 1),
      {
        ...payout(4n, BUYER_A, 904n, 10n, "40000", 1),
        loai: "HoanTien",
      },
    ]
  })

  const get = (path: string, user = SELLER) =>
    request(app.getHttpServer())
      .get(`/api/v1/seller/wallet${path}`)
      .set("Authorization", tokens.get(user)!)

  it("yêu cầu phiên người bán", async () => {
    await request(app.getHttpServer()).get("/api/v1/seller/wallet").expect(401)
    await get("", BUYER_A).expect(403)
    await get("/transactions", BUYER_A).expect(403)
  })

  it("chưa có ví trả số dư 0; tạm giữ là tiền hàng ròng của đơn đã thu chưa giải ngân", async () => {
    const res = await get("").expect(200)
    expect(SellerWalletGetSummaryResponse.parse(res.body)).toEqual({
      available: "0",
      held: "240000",
      status: "HoatDong",
    })
    fake.tables.viDienTu!.push({
      idNguoiDung: SELLER,
      soDu: "105000",
      trangThai: "BiKhoa",
    })
    const wallet = await get("").expect(200)
    expect(wallet.body).toEqual({
      available: "105000",
      held: "240000",
      status: "BiKhoa",
    })
    const other = await get("", OTHER_SELLER).expect(200)
    expect(other.body).toEqual({
      available: "0",
      held: "0",
      status: "HoatDong",
    })
  })

  it("liệt kê giao dịch NhanTien của chính người bán, lọc gian hàng và phân trang", async () => {
    const all = await get("/transactions").expect(200)
    const page = SellerWalletListTransactionsResponse.parse(all.body)
    expect(page.total).toBe(2)
    expect(
      page.items.map((item) => [item.transactionId, item.type, item.amount])
    ).toEqual([
      ["2", "NhanTien", "48000"],
      ["1", "NhanTien", "57000"],
    ])
    expect(page.items[0]).toMatchObject({
      storeId: "11",
      storeName: "Shop Đèn",
      orderId: "906",
      storeOrderCode: "DS906-11",
      status: "ThanhCong",
    })

    const first = await get("/transactions?limit=1").expect(200)
    expect(first.body.items.map((item: Row) => item.transactionId)).toEqual([
      "2",
    ])
    const next = await get(
      `/transactions?limit=1&cursor=${first.body.nextCursor}`
    ).expect(200)
    expect(next.body.items.map((item: Row) => item.transactionId)).toEqual([
      "1",
    ])
    expect(next.body.nextCursor).toBeNull()

    const byStore = await get("/transactions?storeId=10").expect(200)
    expect(byStore.body.items.map((item: Row) => item.transactionId)).toEqual([
      "1",
    ])
    const closed = await get("/transactions?storeId=12").expect(200)
    expect(closed.body).toEqual({ nextCursor: null, total: 0, items: [] })
    const foreign = await get("/transactions?storeId=20").expect(404)
    expect(foreign.body.error.code).toBe("NOT_FOUND")

    const today = new Date(now + 7 * 3_600_000).toISOString().slice(0, 10)
    const recent = await get(`/transactions?from=${today}`).expect(200)
    expect(recent.body.total).toBe(0)
    const old = new Date(now - 10 * DAY + 7 * 3_600_000)
      .toISOString()
      .slice(0, 10)
    const range = await get(`/transactions?from=${old}&to=${today}`).expect(200)
    expect(range.body.total).toBe(2)

    const other = await get("/transactions", OTHER_SELLER).expect(200)
    expect(other.body.items.map((item: Row) => item.transactionId)).toEqual([
      "3",
    ])
  })

  it("từ chối query sai", async () => {
    for (const query of [
      "limit=0",
      "limit=1.5",
      "limit=",
      "type=HoanTien",
      "from=2026-12-02&to=2026-12-01",
      "from=29-11-2026",
      "from=2026-02-30",
      "cursor=abc",
      "storeId=0",
      "extra=1",
    ])
      await get(`/transactions?${query}`).expect(400)
  })
})
