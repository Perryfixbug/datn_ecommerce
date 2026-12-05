import "reflect-metadata"
import type { INestApplication } from "@nestjs/common"
import request from "supertest"
import {
  BuyerWalletGetSummaryResponse,
  BuyerWalletListTransactionsResponse,
  BuyerWalletVerifyTopUpReturnResponse,
} from "../../../packages/api-contract/src/generated/shop.js"
import { vnpaySign } from "../src/modules/shop-checkout/vnpay.js"
import { ShopWalletController } from "../src/modules/shop-wallet/shop-wallet.controller.js"
import { ShopWalletService } from "../src/modules/shop-wallet/shop-wallet.service.js"
import { FakeDb } from "./shop-fake-db.js"
import {
  BUYER_A,
  BUYER_B,
  DAY,
  SELLER,
  VNPAY_SECRET,
  VNPAY_URL,
  createShopApp,
  seed,
  sentMail,
  walletProviders,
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
      [ShopWalletService, ...walletProviders],
      {
        VNPAY_TMN_CODE: "TMNTEST",
        VNPAY_HASH_SECRET: VNPAY_SECRET,
        VNPAY_PAYMENT_URL: VNPAY_URL,
        VNPAY_RETURN_URL: "https://shop.test/checkout/vnpay-return",
      }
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
    const noPin = { pinSet: false, pinLockedUntil: null, lastPayout: null }
    expect(BuyerWalletGetSummaryResponse.parse(own.body)).toEqual({
      available: "1000000",
      status: "HoatDong",
      ...noPin,
    })
    const none = await get("", BUYER_B).expect(200)
    expect(none.body).toEqual({ available: "0", status: "HoatDong", ...noPin })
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

  const send = (
    method: "post" | "put",
    path: string,
    body: object,
    buyer = BUYER_A
  ) =>
    request(app.getHttpServer())
      [method](`/api/v1/wallet${path}`)
      .set("Authorization", tokens.get(buyer)!)
      .send(body)
  const wallet = (user = BUYER_A) =>
    fake.table("viDienTu").find((row) => row.idNguoiDung === user)!
  const account = {
    bankName: "Vietcombank",
    accountNumber: "0123456789",
    accountName: "nguyễn  văn a",
  }

  it("đặt mã PIN lần đầu, đổi mã PIN cần mã hiện tại", async () => {
    await send("put", "/pin", { pin: "12345" }).expect(400)
    await send("put", "/pin", { pin: "123456", extra: 1 }).expect(400)
    await send("put", "/pin", { pin: "123456" }).expect(204)
    expect(String(wallet().maPinHash)).toMatch(/^scrypt:/)
    expect((await get("").expect(200)).body.pinSet).toBe(true)

    // Người mua chưa có ví: tạo ví khi đặt PIN.
    await send("put", "/pin", { pin: "654321" }, BUYER_B).expect(204)
    expect(wallet(BUYER_B)).toMatchObject({ soDu: "0", trangThai: "HoatDong" })

    const missing = await send("put", "/pin", { pin: "111111" }).expect(400)
    expect(missing.body.error.code).toBe("VALIDATION_ERROR")
    const wrong = await send("put", "/pin", {
      pin: "111111",
      currentPin: "000000",
    }).expect(400)
    expect(wrong.body.error.code).toBe("WALLET_PIN_INVALID")
    expect(wallet().soLanNhapSaiPin).toBe(1)
    await send("put", "/pin", {
      pin: "111111",
      currentPin: "123456",
    }).expect(204)
    expect(wallet().soLanNhapSaiPin).toBe(0)
  })

  it("rút tiền giả lập: cần PIN, trừ số dư, ghi giao dịch Rut và thông báo", async () => {
    const withdraw = (body: object) => send("post", "/withdrawals", body)
    const required = await withdraw({
      amount: "100000",
      ...account,
      pin: "123456",
    }).expect(409)
    expect(required.body.error.code).toBe("WALLET_PIN_REQUIRED")
    await send("put", "/pin", { pin: "123456" }).expect(204)

    await withdraw({ amount: "9999", ...account, pin: "123456" }).expect(400)
    await withdraw({
      amount: "100000",
      ...account,
      accountNumber: "12ab",
      pin: "123456",
    }).expect(400)

    const res = await withdraw({
      amount: "300000",
      ...account,
      pin: "123456",
    }).expect(201)
    const result = res.body
    expect(result).toMatchObject({
      amount: "300000",
      status: "ThanhCong",
      available: "700000",
      payout: {
        bankName: "Vietcombank",
        accountLast4: "6789",
        accountName: "NGUYỄN VĂN A",
      },
    })
    expect(result.code).toMatch(/^RUT/)
    expect(result.payout.reference).toMatch(/^SIM/)
    expect(result.payout.transferNote).toBe(`ANHA ${result.code}`)
    expect(wallet().soDu).toBe("700000")
    expect(
      fake.table("thongBao").find((row) => row.idNguoiDung === BUYER_A)
    ).toMatchObject({ tieuDe: "Rút tiền thành công", loaiDoiTuong: "wallet" })

    const list = await get("/transactions?type=Rut").expect(200)
    expect(list.body.items[0]).toMatchObject({
      type: "Rut",
      amount: "-300000",
      orderId: null,
      payout: { accountLast4: "6789" },
    })
    const summary = await get("").expect(200)
    expect(summary.body.lastPayout).toEqual({
      bankName: "Vietcombank",
      accountNumber: "0123456789",
      accountName: "NGUYỄN VĂN A",
    })

    const poor = await withdraw({
      amount: "800000",
      ...account,
      pin: "123456",
    }).expect(409)
    expect(poor.body.error.code).toBe("WALLET_INSUFFICIENT")
    expect(wallet().soDu).toBe("700000")
  })

  it("sai PIN 5 lần thì khóa 30 phút; ví bị khóa không rút được", async () => {
    await send("put", "/pin", { pin: "123456" }).expect(204)
    const body = { amount: "100000", ...account, pin: "000000" }
    for (let attempt = 1; attempt < 5; attempt++) {
      const res = await send("post", "/withdrawals", body).expect(400)
      expect(res.body.error.message).toContain(`còn ${5 - attempt} lần`)
    }
    const locked = await send("post", "/withdrawals", body).expect(409)
    expect(locked.body.error.code).toBe("WALLET_PIN_LOCKED")
    const correct = await send("post", "/withdrawals", {
      ...body,
      pin: "123456",
    }).expect(409)
    expect(correct.body.error.code).toBe("WALLET_PIN_LOCKED")
    expect((await get("").expect(200)).body.pinLockedUntil).not.toBeNull()
    expect(wallet().soDu).toBe("1000000")

    wallet().khoaTamDen = new Date(Date.now() - 1000)
    wallet().trangThai = "BiKhoa"
    const blocked = await send("post", "/withdrawals", {
      ...body,
      pin: "123456",
    }).expect(409)
    expect(blocked.body.error.code).toBe("WALLET_LOCKED")
  })

  it("nạp tiền: tạo link VNPay ký theo mã NAP, return URL cộng tiền một lần", async () => {
    await send("post", "/top-ups", { amount: "9999" }).expect(400)
    await send("post", "/top-ups", { amount: "50000001" }).expect(400)
    const created = await send("post", "/top-ups", {
      amount: "200000",
    }).expect(201)
    const topUp = created.body
    expect(topUp.code).toMatch(/^NAP/)
    const url = new URL(topUp.paymentUrl)
    expect(url.searchParams.get("vnp_TxnRef")).toBe(topUp.code)
    expect(url.searchParams.get("vnp_Amount")).toBe("20000000")
    expect(
      fake.table("giaoDichVi").find((row) => row.maGiaoDich === topUp.code)
    ).toMatchObject({ loai: "Nap", trangThai: "DangXuLy" })

    const params = {
      vnp_TxnRef: topUp.code,
      vnp_Amount: "20000000",
      vnp_ResponseCode: "00",
      vnp_TransactionStatus: "00",
      vnp_TransactionNo: "15000001",
    }
    const signed = {
      ...params,
      vnp_SecureHash: vnpaySign(params, VNPAY_SECRET),
    }
    const back = (query: object, buyer = BUYER_A) =>
      request(app.getHttpServer())
        .get("/api/v1/wallet/top-ups/vnpay-return")
        .set("Authorization", tokens.get(buyer)!)
        .query(query)
    await back({ ...signed, vnp_Amount: "1" }).expect(400)
    await back(signed, BUYER_B).expect(404)
    const shown = await back(signed).expect(200)
    expect(BuyerWalletVerifyTopUpReturnResponse.parse(shown.body)).toEqual({
      transactionId: topUp.transactionId,
      code: topUp.code,
      amount: "200000",
      status: "ThanhCong",
      available: "1200000",
      responseCode: "00",
    })
    await back(signed).expect(200)
    expect(wallet().soDu).toBe("1200000")
    expect(
      fake
        .table("thongBao")
        .filter((row) => row.tieuDe === "Nạp tiền thành công")
    ).toHaveLength(1)

    const list = await get("/transactions?type=Nap").expect(200)
    expect(list.body.items[0]).toMatchObject({
      type: "Nap",
      amount: "200000",
      status: "ThanhCong",
      orderId: null,
      payout: null,
    })
  })

  it("nạp tiền thất bại hoặc quá hạn chuyển ThatBai, không cộng tiền", async () => {
    const created = await send(
      "post",
      "/top-ups",
      { amount: "100000" },
      BUYER_B
    ).expect(201)
    const params = {
      vnp_TxnRef: created.body.code as string,
      vnp_Amount: "10000000",
      vnp_ResponseCode: "24",
    }
    const failed = await request(app.getHttpServer())
      .get("/api/v1/wallet/top-ups/vnpay-return")
      .set("Authorization", tokens.get(BUYER_B)!)
      .query({ ...params, vnp_SecureHash: vnpaySign(params, VNPAY_SECRET) })
      .expect(200)
    expect(failed.body).toMatchObject({ status: "ThatBai", available: "0" })

    fake.tables.giaoDichVi!.push({
      idGiaoDich: 77n,
      maGiaoDich: "NAPOLD",
      idNguoiDung: BUYER_A,
      idDonHang: null,
      idCuaHang: null,
      loai: "Nap",
      soTien: "50000",
      trangThai: "DangXuLy",
      thoiGian: new Date(Date.now() - DAY),
      thoiGianHoanTat: null,
      ghiChu: null,
    })
    const list = await get("/transactions?type=Nap").expect(200)
    expect(list.body.items[0]).toMatchObject({
      transactionId: "77",
      status: "ThatBai",
    })

    wallet().trangThai = "BiKhoa"
    const locked = await send("post", "/top-ups", { amount: "100000" }).expect(
      409
    )
    expect(locked.body.error.code).toBe("WALLET_LOCKED")
  })

  it("quên PIN: gửi mã qua email, mã đúng thì đặt PIN mới và gỡ khóa", async () => {
    fake.tables.nguoiDung!.find((row) => row.idNguoiDung === BUYER_A)!.email =
      "buyer@example.test"
    await send("put", "/pin", { pin: "123456" }).expect(204)
    wallet().khoaTamDen = new Date(Date.now() + 60_000)
    sentMail.length = 0

    await send("post", "/pin/recovery", {}).expect(202)
    expect(sentMail).toHaveLength(1)
    expect(sentMail[0]!.to).toBe("buyer@example.test")
    const code = /(\d{6})/.exec(sentMail[0]!.text)![1]!
    const again = await send("post", "/pin/recovery", {}).expect(429)
    expect(again.body.error.code).toBe("TOO_MANY_REQUESTS")

    await send("post", "/pin/reset", { code, pin: "12" }).expect(400)
    const wrongCode = code === "000000" ? "111111" : "000000"
    const invalid = await send("post", "/pin/reset", {
      code: wrongCode,
      pin: "654321",
    }).expect(400)
    expect(invalid.body.error.code).toBe("INVALID_RECOVERY_CODE")
    await send("post", "/pin/reset", { code, pin: "654321" }).expect(204)
    expect(wallet()).toMatchObject({ khoaTamDen: null, soLanNhapSaiPin: 0 })
    // Mã chỉ dùng một lần.
    await send("post", "/pin/reset", { code, pin: "111111" }).expect(400)

    const res = await send("post", "/withdrawals", {
      amount: "10000",
      ...account,
      pin: "654321",
    }).expect(201)
    expect(res.body.available).toBe("990000")
    await request(app.getHttpServer())
      .post("/api/v1/wallet/pin/recovery")
      .set("Authorization", tokens.get(SELLER)!)
      .expect(403)
  })
})
