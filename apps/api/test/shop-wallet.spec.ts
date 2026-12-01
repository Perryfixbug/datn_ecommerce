import "reflect-metadata"
import type { INestApplication } from "@nestjs/common"
import request from "supertest"
import {
  BuyerWalletGetSummaryResponse,
  BuyerWalletListTransactionsResponse,
} from "../../../packages/api-contract/src/generated/shop.js"
import { ShopWalletController } from "../src/modules/shop-wallet/shop-wallet.controller.js"
import { ShopWalletService } from "../src/modules/shop-wallet/shop-wallet.service.js"
import { FakeDb } from "./shop-fake-db.js"
import {
  BUYER_A,
  BUYER_B,
  DAY,
  SELLER,
  createShopApp,
  seed,
} from "./shop-test-app.js"

type Row = Record<string, unknown>

describe("API Ví Anhà người mua (C-060)", () => {
  let app: INestApplication
  let fake: FakeDb
  const tokens = new Map<bigint, string>()
  const now = Date.now()

  beforeAll(async () => {
    fake = new FakeDb()
    const created = await createShopApp(
      fake,
      [ShopWalletController],
      [ShopWalletService]
    )
    app = created.app
    tokens.set(BUYER_A, await created.token(BUYER_A))
    tokens.set(BUYER_B, await created.token(BUYER_B))
    tokens.set(SELLER, await created.token(SELLER, "NguoiBan"))
  })
  afterAll(async () => {
    await app?.close()
  })
  beforeEach(() => {
    fake.tables = seed()
    fake.tables.donHang = [
      { idDonHang: 900n, maDonHang: "DH900", idNguoiMua: BUYER_A },
    ]
    fake.tables.donHangRieng = [
      { idDonHang: 900n, idCuaHang: 10n, maDonHangRieng: "DS900" },
    ]
    const tx = (
      id: bigint,
      user: bigint,
      loai: string,
      soTien: string,
      daysAgo: number,
      store: bigint | null
    ) => ({
      idGiaoDich: id,
      maGiaoDich: null,
      idNguoiDung: user,
      idDonHang: 900n,
      idCuaHang: store,
      loai,
      soTien,
      trangThai: "ThanhCong",
      thoiGian: new Date(now - daysAgo * DAY),
      thoiGianHoanTat: new Date(now - daysAgo * DAY),
      ghiChu: null,
    })
    fake.tables.giaoDichVi = [
      tx(1n, BUYER_A, "ThanhToan", "300000", 3, null),
      tx(2n, BUYER_A, "HoanTien", "250000", 2, 10n),
      tx(3n, BUYER_A, "HoanTien", "50000", 1, 10n),
      tx(4n, SELLER, "NhanTien", "100000", 1, 10n),
      tx(5n, BUYER_B, "HoanTien", "70000", 1, 10n),
    ]
  })

  const get = (path: string, buyer = BUYER_A) =>
    request(app.getHttpServer())
      .get(`/api/v1/wallet${path}`)
      .set("Authorization", tokens.get(buyer)!)

  it("yêu cầu phiên người mua", async () => {
    await request(app.getHttpServer()).get("/api/v1/wallet").expect(401)
    await get("", SELLER).expect(403)
  })

  it("trả số dư ví; chưa có ví trả 0 thay vì 404", async () => {
    const own = await get("").expect(200)
    expect(BuyerWalletGetSummaryResponse.parse(own.body)).toEqual({
      available: "1000000",
      status: "HoatDong",
    })
    const none = await get("", BUYER_B).expect(200)
    expect(none.body).toEqual({ available: "0", status: "HoatDong" })
  })

  it("liệt kê giao dịch của chính người mua, số tiền có dấu, lọc loại và phân trang", async () => {
    const all = await get("/transactions").expect(200)
    const page = BuyerWalletListTransactionsResponse.parse(all.body)
    expect(page.total).toBe(3)
    expect(
      page.items.map((item) => [item.transactionId, item.type, item.amount])
    ).toEqual([
      ["3", "HoanTien", "50000"],
      ["2", "HoanTien", "250000"],
      ["1", "ThanhToan", "-300000"],
    ])
    expect(page.items[0]).toMatchObject({
      orderCode: "DH900",
      storeId: "10",
      storeName: "Shop Gỗ",
      storeOrderCode: "DS900",
    })
    expect(page.items[2]).toMatchObject({
      storeId: null,
      storeName: null,
      orderCode: "DH900",
    })

    const refunds = await get("/transactions?type=HoanTien&limit=1").expect(200)
    expect(refunds.body.items.map((item: Row) => item.transactionId)).toEqual([
      "3",
    ])
    const next = await get(
      `/transactions?type=HoanTien&limit=1&cursor=${refunds.body.nextCursor}`
    ).expect(200)
    expect(next.body.items.map((item: Row) => item.transactionId)).toEqual([
      "2",
    ])
    expect(next.body.nextCursor).toBeNull()

    const other = await get("/transactions", BUYER_B).expect(200)
    expect(other.body.items.map((item: Row) => item.transactionId)).toEqual([
      "5",
    ])
  })

  it("từ chối query sai", async () => {
    await get("/transactions?limit=0").expect(400)
    await get("/transactions?limit=abc").expect(400)
    await get("/transactions?type=NhanTien").expect(400)
    await get("/transactions?from=2026-12-02&to=2026-12-01").expect(400)
    await get("/transactions?from=29-11-2026").expect(400)
    await get("/transactions?cursor=abc").expect(400)
  })
})
