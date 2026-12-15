import "reflect-metadata"
import { PasswordService } from "../src/modules/auth/password.service.js"
import type { INestApplication } from "@nestjs/common"
import request from "supertest"
import {
  CheckoutListStoreVouchersResponse,
  CheckoutPreviewResponse,
  CheckoutVerifyVnpayReturnResponse,
} from "../../../packages/api-contract/src/generated/shop.js"
import {
  allocateDiscount,
  unitPriceFor,
  voucherDiscount,
  voucherProblem,
} from "../src/modules/shop-checkout/checkout-pricing.js"
import { CheckoutQuoteService } from "../src/modules/shop-checkout/checkout-quote.service.js"
import { OrderPlacementService } from "../src/modules/shop-checkout/order-placement.service.js"
import {
  CheckoutController,
  CheckoutOrdersController,
  VnpayIpnController,
} from "../src/modules/shop-checkout/shop-checkout.controller.js"
import { VnpayConfigService } from "../src/modules/shop-checkout/vnpay-config.service.js"
import { VnpayPaymentService } from "../src/modules/shop-checkout/vnpay-payment.service.js"
import {
  buildVnpayUrl,
  vnpayDate,
  vnpaySign,
  vnpayVerify,
} from "../src/modules/shop-checkout/vnpay.js"
import { OrderLifecycleService } from "../src/modules/shop-orders/order-lifecycle.service.js"
import { FakeDb } from "./shop-fake-db.js"
import {
  BUYER_A,
  BUYER_B,
  SELLER,
  VNPAY_SECRET,
  VNPAY_URL,
  walletProviders,
  createShopApp,
  seed,
} from "./shop-test-app.js"
import { fakeGhn } from "./ghn-test.js"

type Row = Record<string, unknown>

describe("checkout: phép tính thuần và VNPay", () => {
  it("áp giá sỉ theo bậc khớp số lượng, không khớp thì dùng giá lẻ", () => {
    const tiers = [
      { minQuantity: 3, maxQuantity: 5, unitPrice: "90000" },
      { minQuantity: 6, unitPrice: "80000" },
    ]
    expect(unitPriceFor(100000n, tiers, 2)).toEqual({
      unitPrice: 100000n,
      wholesaleApplied: false,
    })
    expect(unitPriceFor(100000n, tiers, 3)).toEqual({
      unitPrice: 90000n,
      wholesaleApplied: true,
    })
    expect(unitPriceFor(100000n, tiers, 5).unitPrice).toBe(90000n)
    expect(unitPriceFor(100000n, tiers, 100).unitPrice).toBe(80000n)
    expect(unitPriceFor(100000n, "sai", 3).wholesaleApplied).toBe(false)
  })

  it("giảm voucher theo phần trăm có trần, số tiền không vượt tiền hàng, chưa đạt tối thiểu thì 0", () => {
    const percent = {
      loaiGiam: "PhanTram",
      giaTri: "10.00",
      giamToiDa: "20000",
      donToiThieu: "100000",
    }
    expect(voucherDiscount(percent, 150000n)).toBe(15000n)
    expect(voucherDiscount(percent, 900000n)).toBe(20000n)
    expect(voucherDiscount(percent, 99999n)).toBe(0n)
    const fixed = {
      loaiGiam: "SoTien",
      giaTri: "50000.00",
      giamToiDa: null,
      donToiThieu: "0",
    }
    expect(voucherDiscount(fixed, 30000n)).toBe(30000n)
  })

  it("phân loại lỗi voucher theo thời gian, lượt và người dùng", () => {
    const now = new Date("2026-11-29T00:00:00Z")
    const base = {
      trangThai: "DangChay",
      batDau: new Date("2026-11-01T00:00:00Z"),
      ketThuc: new Date("2026-12-01T00:00:00Z"),
      thoiGianKetThucSom: null,
      soLuong: 2,
      usedCount: 0,
      usedByBuyer: false,
    }
    expect(voucherProblem(base, now)).toBeNull()
    expect(
      voucherProblem({ ...base, batDau: new Date("2026-11-30T00:00:00Z") }, now)
    ).toBe("VOUCHER_NOT_STARTED")
    expect(voucherProblem({ ...base, ketThuc: now }, now)).toBe("VOUCHER_ENDED")
    expect(voucherProblem({ ...base, thoiGianKetThucSom: now }, now)).toBe(
      "VOUCHER_ENDED"
    )
    expect(voucherProblem({ ...base, usedCount: 2 }, now)).toBe(
      "VOUCHER_USED_UP"
    )
    expect(voucherProblem({ ...base, usedByBuyer: true }, now)).toBe(
      "VOUCHER_ALREADY_USED"
    )
  })

  it("phân bổ giảm giá đủ tổng", () => {
    const shares = allocateDiscount([270000n, 30000n], 20000n)
    expect(shares.reduce((a, b) => a + b, 0n)).toBe(20000n)
    expect(allocateDiscount([1000n], 0n)).toEqual([0n])
  })

  it("ký HMAC-SHA512 theo thứ tự khóa và phát hiện tham số bị sửa", () => {
    const params = {
      vnp_TxnRef: "123",
      vnp_Amount: "10000",
      vnp_OrderInfo: "Thanh toan don",
    }
    const signed = { ...params, vnp_SecureHash: vnpaySign(params, "secret") }
    expect(vnpayVerify(signed, "secret")).toBe(true)
    expect(
      vnpayVerify({ ...signed, vnp_SecureHashType: "HmacSHA512" }, "secret")
    ).toBe(true)
    expect(vnpayVerify({ ...signed, vnp_Amount: "20000" }, "secret")).toBe(
      false
    )
    expect(vnpayVerify({ ...signed, vnp_Extra: "x" }, "secret")).toBe(false)
    expect(vnpayVerify({ ...signed, vnp_SecureHash: "abc" }, "secret")).toBe(
      false
    )
    expect(vnpayDate(new Date("2026-11-29T17:30:05Z"))).toBe("20261130003005")
    const url = new URL(
      buildVnpayUrl(
        {
          tmnCode: "TMN",
          hashSecret: "secret",
          paymentUrl: VNPAY_URL,
          returnUrl: "https://shop.test/return",
        },
        {
          txnRef: "9",
          amount: 150000n,
          orderInfo: "Thanh toan don DH1",
          ipAddress: "127.0.0.1",
          createdAt: new Date(0),
          expiresAt: new Date(900000),
        }
      )
    )
    const query = Object.fromEntries(url.searchParams)
    expect(query.vnp_Amount).toBe("15000000")
    expect(vnpayVerify(query, "secret")).toBe(true)
  })
})

describe("API checkout người mua (C-030–C-037)", () => {
  let app: INestApplication
  let fake: FakeDb
  // GHN giả: phí mặc định 0 để các tổng tiền cũ giữ nguyên; test phí đặt riêng.
  const ghn = fakeGhn()
  const tokens = new Map<bigint, string>()
  const token = async (id: bigint, role?: string) => {
    void role
    return tokens.get(id)!
  }

  beforeAll(async () => {
    fake = new FakeDb()
    const created = await createShopApp(
      fake,
      [CheckoutController, CheckoutOrdersController, VnpayIpnController],
      [
        CheckoutQuoteService,
        OrderPlacementService,
        VnpayConfigService,
        VnpayPaymentService,
        OrderLifecycleService,
        ...walletProviders,
      ],
      {
        VNPAY_TMN_CODE: "TMNTEST",
        VNPAY_HASH_SECRET: VNPAY_SECRET,
        VNPAY_PAYMENT_URL: VNPAY_URL,
        VNPAY_RETURN_URL: "https://shop.test/checkout/vnpay",
      },
      undefined,
      ghn.fetch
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
    fake.hooks = {}
    ghn.state.fee = 0
    ghn.state.fail = 0
  })

  const http = () => request(app.getHttpServer())
  const preview = (body: Row, buyer = BUYER_A) =>
    http()
      .post("/api/v1/checkout/preview")
      .set("Authorization", tokens.get(buyer)!)
      .send(body)
  const place = (body: Row, key = "key-aaaaaaaaaaaaaaaa", buyer = BUYER_A) =>
    http()
      .post("/api/v1/orders")
      .set("Authorization", tokens.get(buyer)!)
      .set("Idempotency-Key", key)
      .send(body)
  const variant = (id: bigint) =>
    fake.table("bienThe").find((row) => row.idBienThe === id)!

  it("phí giao GHN theo từng đơn shop: địa chỉ mới 2 cấp, kiện ghép từ biến thể, ghi vào đơn", async () => {
    ghn.state.fee = 32000
    // Địa chỉ nhận riêng của test này để không dùng lại phí đã cache.
    fake.table("diaChi").push({
      idDiaChi: 23n,
      idNguoiMua: BUYER_A,
      nguoiNhan: "Người A",
      soDienThoai: "0900000001",
      tinh: "Thành phố Hà Nội",
      xa: "Phường Hoàn Kiếm",
      diaChiChiTiet: "Số 9",
    })
    const before = ghn.calls.length
    const response = await preview({
      cartItemIds: ["1000", "1001"],
      addressId: "23",
    }).expect(200)
    const quote = CheckoutPreviewResponse.parse(response.body)
    expect(
      quote.groups.map((group) => [
        group.storeId,
        group.shippingFee,
        group.total,
      ])
    ).toEqual([
      ["10", "32000", "302000"],
      ["11", "32000", "82000"],
    ])
    expect(quote).toMatchObject({ shippingFee: "64000", total: "384000" })
    const fees = ghn.calls
      .slice(before)
      .filter((call) => call.path.endsWith("/shipping-order/fee"))
    expect(fees).toHaveLength(2)
    expect(fees[0]!.headers).toMatchObject({
      Token: "test-ghn-token",
      ShopId: "885",
    })
    // Shop 10 ở Phường Hoàn Kiếm (2003) giao trong cùng phường; 3 sản phẩm 5 kg
    // chồng theo chiều cao → 15 kg, dịch vụ hàng nhẹ (2).
    expect(fees[0]!.body).toMatchObject({
      service_type_id: 2,
      is_new_from_address: true,
      from_ward_id_v2: 2003,
      from_address_v2: "Kho 10, Phường Hoàn Kiếm, Thành phố Hà Nội",
      is_new_to_address: true,
      to_ward_id_v2: 2003,
      to_address_v2: "Số 9, Phường Hoàn Kiếm, Thành phố Hà Nội",
      weight: 15000,
      length: 60,
      width: 40,
      height: 90,
      insurance_value: 270000,
    })

    const created = await place({
      checkoutId: quote.checkoutId,
      paymentMethod: "COD",
    }).expect(201)
    expect(created.body.total).toBe("384000")
    expect(
      fake
        .table("donHangRieng")
        .map((row) => [row.idCuaHang, String(row.phiVanChuyen)])
    ).toEqual([
      [10n, "32000"],
      [11n, "32000"],
    ])
  })

  it("VNPay: vnp_Amount gồm phí giao GHN theo địa chỉ đã đổi trước khi đặt", async () => {
    // Hai địa chỉ riêng của test để phí không lấy từ cache của test khác.
    for (const [idDiaChi, detail] of [
      [24n, "Số 24"],
      [25n, "Số 25"],
    ] as const)
      fake.table("diaChi").push({
        idDiaChi,
        idNguoiMua: BUYER_A,
        nguoiNhan: "Người A",
        soDienThoai: "0900000001",
        tinh: "Thành phố Hà Nội",
        xa: "Phường Hoàn Kiếm",
        diaChiChiTiet: detail,
      })
    ghn.state.fee = 30000
    const { body: quote } = await preview({
      buyNow: { productId: "100", variantId: "1000", quantity: 1 },
      addressId: "24",
    }).expect(200)
    expect(quote).toMatchObject({ shippingFee: "30000", total: "130000" })

    ghn.state.fee = 45000
    const moved = await http()
      .patch(`/api/v1/checkout/${quote.checkoutId}/address`)
      .set("Authorization", tokens.get(BUYER_A)!)
      .send({ addressId: "25" })
      .expect(200)
    expect(moved.body).toMatchObject({ shippingFee: "45000", total: "145000" })

    const placed = await place(
      { checkoutId: quote.checkoutId, paymentMethod: "QR" },
      "key-ship-qr-aaaaaaaa"
    ).expect(201)
    expect(placed.body.total).toBe("145000")
    const query = Object.fromEntries(
      new URL(placed.body.paymentUrl).searchParams
    )
    expect(query.vnp_Amount).toBe("14500000")
    expect(vnpayVerify(query, VNPAY_SECRET)).toBe(true)
    expect(String(fake.table("donHang")[0]!.soTien)).toBe("145000")
  })

  it("GHN lỗi hoặc không khớp địa chỉ: 503 SHIPPING_UNAVAILABLE, không có báo giá", async () => {
    ghn.state.fail = 500
    const failed = await preview(
      {
        buyNow: { productId: "100", variantId: "1000", quantity: 2 },
        addressId: "21",
      },
      BUYER_B
    ).expect(503)
    expect(failed.body.error.code).toBe("SHIPPING_UNAVAILABLE")
    expect(fake.table("phienThanhToan")).toHaveLength(0)

    ghn.state.fail = 0
    const address = fake.table("diaChi").find((row) => row.idDiaChi === 21n)!
    address.xa = "Phường Không Có"
    const unknown = await preview(
      {
        buyNow: { productId: "100", variantId: "1000", quantity: 2 },
        addressId: "21",
      },
      BUYER_B
    ).expect(503)
    expect(unknown.body.error.code).toBe("SHIPPING_UNAVAILABLE")
  })

  it("yêu cầu phiên người mua", async () => {
    await http().post("/api/v1/checkout/preview").send({}).expect(401)
    await http()
      .post("/api/v1/checkout/preview")
      .set("Authorization", await token(SELLER, "NguoiBan"))
      .send({ cartItemIds: ["1000"], addressId: "20" })
      .expect(403)
  })

  it("báo giá từ giỏ theo nhóm gian hàng, áp giá sỉ và liệt kê phương thức", async () => {
    fake.table("viDienTu")[0]!.maPinHash = await new PasswordService().hash(
      "123456"
    )
    const response = await preview({
      cartItemIds: ["1000", "1001"],
      addressId: "20",
    }).expect(200)
    const quote = CheckoutPreviewResponse.parse(response.body)
    expect(
      quote.groups.map((group) => [group.storeId, group.subtotal, group.total])
    ).toEqual([
      ["10", "270000", "270000"],
      ["11", "50000", "50000"],
    ])
    expect(quote.groups[0]!.items[0]).toMatchObject({
      cartItemId: "1000",
      unitPrice: "90000",
      retailPrice: "100000",
      wholesaleApplied: true,
    })
    expect(quote).toMatchObject({
      subtotal: "320000",
      shippingFee: "0",
      discount: "0",
      total: "320000",
      methods: ["COD", "QR", "Vi"],
      walletBalance: "1000000",
      walletPinSet: true,
      address: { addressId: "20", provinceCode: "01", wardCode: "00004" },
    })
    expect(fake.table("phienThanhToan")).toHaveLength(1)
  })

  it("từ chối body sai, dòng giỏ/địa chỉ của người khác và hàng không bán được", async () => {
    await preview({
      cartItemIds: ["1000"],
      buyNow: { productId: "100", variantId: "1000", quantity: 1 },
      addressId: "20",
    }).expect(400)
    await preview({ addressId: "20" }).expect(400)
    await preview({ cartItemIds: ["1000", "1000"], addressId: "20" }).expect(
      400
    )
    await preview({ cartItemIds: ["1000"], addressId: "21" }).expect(404)
    await preview({ cartItemIds: ["1000"], addressId: "20" }, BUYER_B).expect(
      404
    )
    await preview({
      buyNow: { productId: "101", variantId: "1000", quantity: 1 },
      addressId: "20",
    }).expect(404)
    const closed = await preview({
      buyNow: { productId: "102", variantId: "1002", quantity: 1 },
      addressId: "20",
    }).expect(409)
    expect(closed.body.error).toMatchObject({
      code: "ITEM_UNAVAILABLE",
      details: [{ field: "buyNow.quantity" }],
    })
    const stock = await preview({
      buyNow: { productId: "101", variantId: "1001", quantity: 3 },
      addressId: "20",
    }).expect(409)
    expect(stock.body.error.code).toBe("OUT_OF_STOCK")
    expect(fake.table("phienThanhToan")).toHaveLength(0)
  })

  it("báo giá không địa chỉ: tiền hàng và voucher tính trước, phí giao và tổng chưa tính; đặt khi chưa chọn địa chỉ trả 400 ADDRESS_REQUIRED", async () => {
    ghn.state.fee = 18000
    const before = ghn.calls.length
    const { body } = await preview({ cartItemIds: ["1000", "1001"] }).expect(
      200
    )
    const quote = CheckoutPreviewResponse.parse(body)
    // Tiền hàng có; phí giao, tổng và địa chỉ chưa tính; chưa có phương thức.
    expect(quote.subtotal).toBe("320000")
    expect(quote.address).toBeNull()
    expect(quote.shippingFee).toBeNull()
    expect(quote.total).toBeNull()
    expect(quote.methods).toEqual([])
    for (const group of quote.groups) {
      expect(group.shippingFee).toBeNull()
      expect(group.total).toBeNull()
    }
    // Chưa có địa chỉ thì không gọi GHN tính phí.
    const fees = ghn.calls
      .slice(before)
      .filter((call) => call.path.endsWith("/shipping-order/fee"))
    expect(fees).toHaveLength(0)

    const auth = await token(BUYER_A)
    const base = `/api/v1/checkout/${quote.checkoutId}`

    // Áp voucher khi chưa có địa chỉ: giảm giá tính được, tổng vẫn chưa tính.
    const options = await http()
      .get(`${base}/stores/10/vouchers`)
      .set("Authorization", auth)
      .expect(200)
    const list = CheckoutListStoreVouchersResponse.parse(options.body)
    const eligible = list.items.find((item) => item.eligible)
    if (eligible) {
      const applied = await http()
        .post(`${base}/vouchers`)
        .set("Authorization", auth)
        .send({ storeId: "10", code: eligible.code })
        .expect(200)
      const afterVoucher = CheckoutPreviewResponse.parse(applied.body)
      expect(Number(afterVoucher.discount)).toBeGreaterThan(0)
      expect(afterVoucher.total).toBeNull()
      expect(afterVoucher.shippingFee).toBeNull()
    }

    // Đặt khi chưa chọn địa chỉ bị chặn.
    const blocked = await place({
      checkoutId: quote.checkoutId,
      paymentMethod: "COD",
    }).expect(400)
    expect(blocked.body.error.code).toBe("ADDRESS_REQUIRED")

    // Chọn địa chỉ: phí giao và tổng được tính, có phương thức, đặt được.
    const withAddr = await http()
      .patch(`${base}/address`)
      .set("Authorization", auth)
      .send({ addressId: "20" })
      .expect(200)
    const filled = CheckoutPreviewResponse.parse(withAddr.body)
    expect(filled.address?.addressId).toBe("20")
    expect(filled.shippingFee).not.toBeNull()
    expect(filled.total).toBe(
      String(
        Number(filled.subtotal) +
          Number(filled.shippingFee) -
          Number(filled.discount)
      )
    )
    expect(filled.methods.length).toBeGreaterThan(0)
    await place({
      checkoutId: quote.checkoutId,
      paymentMethod: "COD",
    }).expect(201)
  })

  it("đổi địa chỉ, áp/gỡ voucher và chặn báo giá của người khác hoặc hết hạn", async () => {
    const { body: quote } = await preview({
      cartItemIds: ["1000", "1001"],
      addressId: "20",
    })
    const base = `/api/v1/checkout/${quote.checkoutId}`
    const auth = await token(BUYER_A)

    const moved = await http()
      .patch(`${base}/address`)
      .set("Authorization", auth)
      .send({ addressId: "22" })
      .expect(200)
    expect(moved.body.address).toMatchObject({
      addressId: "22",
      wardCode: "00008",
    })
    await http()
      .patch(`${base}/address`)
      .set("Authorization", auth)
      .send({ addressId: "21" })
      .expect(404)
    await http()
      .patch(`${base}/address`)
      .set("Authorization", await token(BUYER_B))
      .send({ addressId: "21" })
      .expect(404)

    const options = await http()
      .get(`${base}/stores/10/vouchers`)
      .set("Authorization", auth)
      .expect(200)
    const list = CheckoutListStoreVouchersResponse.parse(options.body)
    expect(list.items.map((item) => item.code)).toEqual(["GIAM10"])
    expect(list.items[0]).toMatchObject({
      eligible: true,
      estimatedDiscount: "20000",
      applied: false,
    })
    await http()
      .get(`${base}/stores/12/vouchers`)
      .set("Authorization", auth)
      .expect(404)

    const applied = await http()
      .post(`${base}/vouchers`)
      .set("Authorization", auth)
      .send({ storeId: "10", code: "giam10" })
      .expect(200)
    expect(applied.body.groups[0]).toMatchObject({
      discount: "20000",
      total: "250000",
      voucher: { code: "GIAM10", discountType: "PhanTram" },
    })
    expect(applied.body.total).toBe("300000")
    const usedUp = await http()
      .post(`${base}/vouchers`)
      .set("Authorization", auth)
      .send({ storeId: "10", code: "HETLUOT" })
      .expect(409)
    expect(usedUp.body.error.code).toBe("VOUCHER_USED_UP")
    const early = await http()
      .post(`${base}/vouchers`)
      .set("Authorization", auth)
      .send({ storeId: "10", code: "SAPTOI" })
      .expect(409)
    expect(early.body.error.code).toBe("VOUCHER_NOT_STARTED")
    await http()
      .post(`${base}/vouchers`)
      .set("Authorization", auth)
      .send({ storeId: "10", code: "KHONGCO" })
      .expect(404)
    await http()
      .post(`${base}/vouchers`)
      .set("Authorization", auth)
      .send({ storeId: "10", code: "a" })
      .expect(400)

    const removed = await http()
      .delete(`${base}/vouchers/10`)
      .set("Authorization", auth)
      .expect(200)
    expect(removed.body.discount).toBe("0")

    fake.table("phienThanhToan")[0]!.hetHanLuc = new Date(Date.now() - 1000)
    const expired = await http()
      .patch(`${base}/address`)
      .set("Authorization", auth)
      .send({ addressId: "20" })
      .expect(409)
    expect(expired.body.error.code).toBe("CHECKOUT_EXPIRED")
  })

  it("đặt COD: trừ tồn, ghi lượt voucher, xóa giỏ, tạo đơn shop và trả lại kết quả cũ khi gửi lặp", async () => {
    const { body: quote } = await preview({
      cartItemIds: ["1000", "1001"],
      addressId: "20",
    })
    const auth = await token(BUYER_A)
    await http()
      .post(`/api/v1/checkout/${quote.checkoutId}/vouchers`)
      .set("Authorization", auth)
      .send({ storeId: "10", code: "GIAM10" })
      .expect(200)
    const body = {
      checkoutId: quote.checkoutId,
      paymentMethod: "COD",
      storeNotes: [{ storeId: "10", note: "Giao giờ hành chính" }],
    }

    await http()
      .post("/api/v1/orders")
      .set("Authorization", auth)
      .send(body)
      .expect(400)
    await place(body, "short").expect(400)

    const created = await place(body).expect(201)
    expect(created.body).toMatchObject({
      paymentMethod: "COD",
      paymentStatus: "Cho",
      total: "300000",
      paymentUrl: null,
      paymentExpiresAt: null,
    })
    expect(
      created.body.storeOrders.map((order: Row) => [
        order.storeId,
        order.status,
        order.total,
      ])
    ).toEqual([
      ["10", "ChoXacNhan", "250000"],
      ["11", "ChoXacNhan", "50000"],
    ])
    expect(variant(1000n).tonKho).toBe(7)
    expect(variant(1001n).tonKho).toBe(1)
    expect(
      fake.table("chiTietGioHang").filter((row) => row.idNguoiMua === BUYER_A)
    ).toHaveLength(0)
    expect(fake.table("luotDungVoucher")).toEqual([
      expect.objectContaining({ idVoucher: 500n, idNguoiMua: BUYER_A }),
    ])
    const lines = fake
      .table("chiTietDonHang")
      .filter((row) => row.idCuaHang === 10n)
    expect(lines).toEqual([
      expect.objectContaining({
        donGia: "90000",
        soLuong: 3,
        giamGiaPhanBo: "20000",
      }),
    ])
    expect(
      fake.table("donHangRieng").find((row) => row.idCuaHang === 10n)?.ghiChu
    ).toBe("Giao giờ hành chính")
    expect(
      fake.table("suKienDonHang").filter((row) => row.loai === "DatHang")
    ).toHaveLength(2)

    const replay = await place(body).expect(201)
    expect(replay.body).toEqual(created.body)
    expect(fake.table("donHang")).toHaveLength(1)

    const reused = await place({ ...body, paymentMethod: "QR" }).expect(409)
    expect(reused.body).toMatchObject({
      error: { code: "IDEMPOTENCY_KEY_REUSED" },
      quote: null,
    })
    const again = await place(body, "key-bbbbbbbbbbbbbbbb").expect(409)
    expect(again.body).toMatchObject({
      error: { code: "CHECKOUT_ALREADY_PLACED" },
      quote: null,
    })
    expect(fake.table("donHang")).toHaveLength(1)
  })

  it("trả báo giá mới khi giá đổi hoặc báo giá hết hạn, không tạo đơn", async () => {
    const { body: quote } = await preview({
      cartItemIds: ["1001"],
      addressId: "20",
    })
    variant(1001n).gia = "55000"
    const changed = await place({
      checkoutId: quote.checkoutId,
      paymentMethod: "COD",
    }).expect(409)
    expect(changed.body.error.code).toBe("QUOTE_CHANGED")
    expect(CheckoutPreviewResponse.parse(changed.body.quote).total).toBe(
      "55000"
    )

    fake.table("phienThanhToan")[0]!.hetHanLuc = new Date(Date.now() - 1000)
    const expired = await place(
      { checkoutId: quote.checkoutId, paymentMethod: "COD" },
      "key-cccccccccccccccc"
    ).expect(409)
    expect(expired.body.error.code).toBe("CHECKOUT_EXPIRED")
    expect(expired.body.quote.total).toBe("55000")

    const ok = await place(
      { checkoutId: quote.checkoutId, paymentMethod: "COD" },
      "key-dddddddddddddddd"
    ).expect(201)
    expect(ok.body.total).toBe("55000")
    expect(fake.table("donHang")).toHaveLength(1)
  })

  it("rollback toàn bộ khi tồn bị trừ đồng thời trong lúc đặt", async () => {
    const { body: quote } = await preview({
      cartItemIds: ["1000", "1001"],
      addressId: "20",
    })
    fake.hooks["bienThe.updateMany"] = async (args) => {
      const where = args.where as { idBienThe: bigint }
      if (where.idBienThe === 1001n) return { count: 0 }
      return fake.delegate("bienThe", false).updateMany(args)
    }
    const response = await place({
      checkoutId: quote.checkoutId,
      paymentMethod: "COD",
    }).expect(409)
    expect(response.body.error).toMatchObject({
      code: "OUT_OF_STOCK",
      details: [{ field: "cartItemIds[1]" }],
    })
    expect(fake.table("donHang")).toHaveLength(0)
    expect(fake.table("khoaChongTrung")).toHaveLength(0)
    expect(variant(1000n).tonKho).toBe(10)
    expect(
      fake.table("chiTietGioHang").filter((row) => row.idNguoiMua === BUYER_A)
    ).toHaveLength(2)
    expect(fake.table("phienThanhToan")[0]!.idDonHang).toBeNull()
  })

  it("thanh toán Ví Anhà cần PIN, ghi nợ một lần; số dư thiếu trả báo giá mới không có Vi", async () => {
    // Ví chưa đặt PIN: báo giá không có Vi nên không đặt được bằng ví.
    const { body: noPin } = await preview({
      cartItemIds: ["1001"],
      addressId: "20",
    })
    expect(noPin).toMatchObject({
      methods: ["COD", "QR"],
      walletPinSet: false,
    })
    const noPinSet = await place({
      checkoutId: noPin.checkoutId,
      paymentMethod: "Vi",
      walletPin: "123456",
    }).expect(400)
    expect(noPinSet.body.error.code).toBe("VALIDATION_ERROR")
    expect(fake.table("donHang")).toHaveLength(0)
    fake.table("viDienTu")[0]!.maPinHash = await new PasswordService().hash(
      "123456"
    )
    fake.table("viDienTu")[0]!.soLanNhapSaiPin = 0
    const { body: quote } = await preview({
      cartItemIds: ["1001"],
      addressId: "20",
    })
    expect(quote.methods).toContain("Vi")
    const missing = await place({
      checkoutId: quote.checkoutId,
      paymentMethod: "Vi",
    }).expect(400)
    expect(missing.body.error.code).toBe("VALIDATION_ERROR")
    await place({
      checkoutId: quote.checkoutId,
      paymentMethod: "Vi",
      walletPin: "12345",
    }).expect(400)
    const wrong = await place({
      checkoutId: quote.checkoutId,
      paymentMethod: "Vi",
      walletPin: "000000",
    }).expect(400)
    expect(wrong.body.error.code).toBe("WALLET_PIN_INVALID")
    expect(fake.table("viDienTu")[0]!.soLanNhapSaiPin).toBe(1)
    expect(fake.table("donHang")).toHaveLength(0)

    const paid = await place({
      checkoutId: quote.checkoutId,
      paymentMethod: "Vi",
      walletPin: "123456",
    }).expect(201)
    expect(fake.table("viDienTu")[0]!.soLanNhapSaiPin).toBe(0)
    expect(paid.body).toMatchObject({
      paymentStatus: "ThanhCong",
      paymentUrl: null,
    })
    expect(fake.table("viDienTu")[0]!.soDu).toBe("950000")
    expect(fake.table("giaoDichVi")).toEqual([
      expect.objectContaining({
        loai: "ThanhToan",
        soTien: "50000",
        idCuaHang: null,
      }),
    ])
    // Gửi lặp cùng khóa trả kết quả cũ; PIN không thuộc khóa chống ghi trùng.
    await place({
      checkoutId: quote.checkoutId,
      paymentMethod: "Vi",
      walletPin: "999999",
    }).expect(201)
    expect(fake.table("viDienTu")[0]!.soDu).toBe("950000")

    const { body: second } = await preview({
      buyNow: { productId: "100", variantId: "1000", quantity: 1 },
      addressId: "20",
    })
    fake.table("viDienTu")[0]!.soDu = "10"
    const short = await place(
      {
        checkoutId: second.checkoutId,
        paymentMethod: "Vi",
        walletPin: "123456",
      },
      "key-eeeeeeeeeeeeeeee"
    ).expect(409)
    expect(short.body.error.code).toBe("WALLET_INSUFFICIENT")
    expect(short.body.quote.methods).toEqual(["COD", "QR"])
    const notOffered = await place(
      {
        checkoutId: second.checkoutId,
        paymentMethod: "Vi",
        walletPin: "123456",
      },
      "key-ffffffffffffffff"
    ).expect(400)
    expect(notOffered.body.error.code).toBe("VALIDATION_ERROR")
  })

  it("VNPay: tạo URL ký, IPN thất bại hủy đơn, trả tồn, trả lượt voucher và đưa hàng về giỏ", async () => {
    const { body: quote } = await preview({
      cartItemIds: ["1000"],
      addressId: "20",
    })
    const auth = await token(BUYER_A)
    await http()
      .post(`/api/v1/checkout/${quote.checkoutId}/vouchers`)
      .set("Authorization", auth)
      .send({ storeId: "10", code: "GIAM10" })
    const placed = await place({
      checkoutId: quote.checkoutId,
      paymentMethod: "QR",
    }).expect(201)
    expect(placed.body.paymentStatus).toBe("Cho")
    const url = new URL(placed.body.paymentUrl)
    expect(url.origin + url.pathname).toBe(VNPAY_URL)
    const query = Object.fromEntries(url.searchParams)
    expect(vnpayVerify(query, VNPAY_SECRET)).toBe(true)
    expect(query).toMatchObject({
      vnp_TxnRef: placed.body.orderId,
      vnp_Amount: "25000000",
      vnp_TmnCode: "TMNTEST",
    })
    expect(fake.table("suKienDonHang")[0]).toMatchObject({
      loai: "DatHang",
      nguoiBanXem: false,
    })
    expect(variant(1000n).tonKho).toBe(7)

    const ipn = (params: Record<string, string>) =>
      http()
        .get("/api/v1/payments/vnpay/ipn")
        .query({ ...params, vnp_SecureHash: vnpaySign(params, VNPAY_SECRET) })
    const result = {
      vnp_TxnRef: placed.body.orderId,
      vnp_Amount: "25000000",
      vnp_ResponseCode: "24",
      vnp_TransactionStatus: "02",
    }

    const tampered = await http()
      .get("/api/v1/payments/vnpay/ipn")
      .query({ ...result, vnp_SecureHash: "0".repeat(128) })
      .expect(200)
    expect(tampered.body).toEqual({
      RspCode: "97",
      Message: "Invalid Checksum",
    })
    expect(
      (await ipn({ ...result, vnp_Amount: "1" }).expect(200)).body.RspCode
    ).toBe("04")
    expect(
      (await ipn({ ...result, vnp_TxnRef: "999" }).expect(200)).body.RspCode
    ).toBe("01")

    expect((await ipn(result).expect(200)).body).toEqual({
      RspCode: "00",
      Message: "Confirm Success",
    })
    expect(fake.table("donHang")[0]!.trangThai).toBe("ThatBai")
    expect(fake.table("donHangRieng")[0]).toMatchObject({
      trangThaiDon: "DaHuy",
      nguoiHuy: "HeThong",
    })
    expect(variant(1000n).tonKho).toBe(10)
    expect(fake.table("luotDungVoucher")).toHaveLength(0)
    expect(
      fake
        .table("chiTietGioHang")
        .find((row) => row.idNguoiMua === BUYER_A && row.idBienThe === 1000n)
        ?.soLuong
    ).toBe(3)
    expect((await ipn(result).expect(200)).body.RspCode).toBe("02")
  })

  it("VNPay: return URL đã ký ghi nhận thành công cho đúng người mua", async () => {
    const { body: quote } = await preview({
      cartItemIds: ["1001"],
      addressId: "20",
    })
    const placed = await place({
      checkoutId: quote.checkoutId,
      paymentMethod: "QR",
    }).expect(201)
    const params = {
      vnp_TxnRef: placed.body.orderId,
      vnp_Amount: "5000000",
      vnp_ResponseCode: "00",
      vnp_TransactionStatus: "00",
      vnp_TransactionNo: "14000001",
    }
    const signed = {
      ...params,
      vnp_SecureHash: vnpaySign(params, VNPAY_SECRET),
    }

    await http()
      .get("/api/v1/checkout/vnpay/return")
      .set("Authorization", await token(BUYER_B))
      .query(signed)
      .expect(404)
    await http()
      .get("/api/v1/checkout/vnpay/return")
      .set("Authorization", await token(BUYER_A))
      .query({ ...signed, vnp_Amount: "1" })
      .expect(400)
    expect(fake.table("donHang")[0]!.trangThai).toBe("Cho")

    const shown = await http()
      .get("/api/v1/checkout/vnpay/return")
      .set("Authorization", await token(BUYER_A))
      .query(signed)
      .expect(200)
    expect(CheckoutVerifyVnpayReturnResponse.parse(shown.body)).toMatchObject({
      paymentStatus: "ThanhCong",
      total: "50000",
      responseCode: "00",
    })
    expect(fake.table("donHang")[0]).toMatchObject({
      trangThai: "ThanhCong",
      maDoiSoat: "14000001",
    })
    expect(
      fake.table("suKienDonHang").some((row) => row.loai === "ThanhToan")
    ).toBe(true)
    expect(fake.table("thongBao")).toEqual([
      expect.objectContaining({ idNguoiDung: SELLER, loaiDoiTuong: "order" }),
    ])
  })

  it("VNPay: quay lại từ VNPay thì lấy lại link cùng hạn, quá hạn hủy đơn và trả 409", async () => {
    const { body: quote } = await preview({
      cartItemIds: ["1000"],
      addressId: "20",
    })
    const placed = await place({
      checkoutId: quote.checkoutId,
      paymentMethod: "QR",
    }).expect(201)
    const path = `/api/v1/orders/${placed.body.orderId}/payment`

    await http().post(path).expect(401)
    await http()
      .post(path)
      .set("Authorization", await token(BUYER_B))
      .expect(404)

    const resumed = await http()
      .post(path)
      .set("Authorization", await token(BUYER_A))
      .expect(200)
    expect(resumed.body.paymentExpiresAt).toBe(placed.body.paymentExpiresAt)
    const query = Object.fromEntries(
      new URL(resumed.body.paymentUrl).searchParams
    )
    expect(vnpayVerify(query, VNPAY_SECRET)).toBe(true)
    expect(query).toMatchObject({
      vnp_TxnRef: placed.body.orderId,
      vnp_Amount: new URL(placed.body.paymentUrl).searchParams.get(
        "vnp_Amount"
      ),
    })
    expect(fake.table("donHang")[0]!.trangThai).toBe("Cho")

    fake.table("donHang")[0]!.hanThanhToan = new Date(Date.now() - 1000)
    const expired = await http()
      .post(path)
      .set("Authorization", await token(BUYER_A))
      .expect(409)
    expect(expired.body.error.code).toBe("PAYMENT_EXPIRED")
    expect(fake.table("donHang")[0]!.trangThai).toBe("Huy")
    expect(variant(1000n).tonKho).toBe(10)

    const again = await http()
      .post(path)
      .set("Authorization", await token(BUYER_A))
      .expect(409)
    expect(again.body.error.code).toBe("PAYMENT_NOT_PENDING")
  })

  it("VNPay: người mua hủy đơn đang chờ thanh toán thì trả tồn và đưa hàng về giỏ", async () => {
    const { body: quote } = await preview({
      cartItemIds: ["1000"],
      addressId: "20",
    })
    const placed = await place({
      checkoutId: quote.checkoutId,
      paymentMethod: "QR",
    }).expect(201)
    const path = `/api/v1/orders/${placed.body.orderId}/payment/cancellation`
    expect(variant(1000n).tonKho).toBe(7)

    await http()
      .post(path)
      .set("Authorization", await token(BUYER_B))
      .expect(404)
    await http()
      .post(path)
      .set("Authorization", await token(BUYER_A))
      .expect(204)
    expect(fake.table("donHang")[0]!.trangThai).toBe("Huy")
    expect(fake.table("donHangRieng")[0]).toMatchObject({
      trangThaiDon: "DaHuy",
      nguoiHuy: "NguoiMua",
    })
    expect(variant(1000n).tonKho).toBe(10)
    expect(
      fake
        .table("chiTietGioHang")
        .find((row) => row.idNguoiMua === BUYER_A && row.idBienThe === 1000n)
        ?.soLuong
    ).toBe(3)
    await http()
      .post(path)
      .set("Authorization", await token(BUYER_A))
      .expect(204)

    fake.table("donHang")[0]!.trangThai = "ThanhCong"
    const paid = await http()
      .post(path)
      .set("Authorization", await token(BUYER_A))
      .expect(409)
    expect(paid.body.error.code).toBe("PAYMENT_NOT_PENDING")
  })

  it("IPN VNPay với mã NAP ghi nhận nạp Ví Anhà, không đụng tới đơn hàng", async () => {
    fake.tables.giaoDichVi = [
      {
        idGiaoDich: 501n,
        maGiaoDich: "NAPTEST1",
        idNguoiDung: BUYER_A,
        idDonHang: null,
        idCuaHang: null,
        loai: "Nap",
        soTien: "150000",
        trangThai: "DangXuLy",
        thoiGian: new Date(),
        thoiGianHoanTat: null,
        ghiChu: null,
      },
    ]
    const ipn = (params: Record<string, string>) =>
      http()
        .get("/api/v1/payments/vnpay/ipn")
        .query({ ...params, vnp_SecureHash: vnpaySign(params, VNPAY_SECRET) })
    const params = {
      vnp_TxnRef: "NAPTEST1",
      vnp_Amount: "15000000",
      vnp_ResponseCode: "00",
      vnp_TransactionStatus: "00",
      vnp_TransactionNo: "16000001",
    }
    expect(
      (await ipn({ ...params, vnp_Amount: "1" }).expect(200)).body.RspCode
    ).toBe("04")
    expect(
      (await ipn({ ...params, vnp_TxnRef: "NAPKHONGCO" }).expect(200)).body
        .RspCode
    ).toBe("01")
    expect((await ipn(params).expect(200)).body.RspCode).toBe("00")
    expect(fake.table("giaoDichVi")[0]).toMatchObject({
      trangThai: "ThanhCong",
      maThamChieuNganHang: "16000001",
    })
    expect(
      fake.table("viDienTu").find((row) => row.idNguoiDung === BUYER_A)!.soDu
    ).toBe("1150000")
    expect((await ipn(params).expect(200)).body.RspCode).toBe("02")
    expect(
      fake.table("viDienTu").find((row) => row.idNguoiDung === BUYER_A)!.soDu
    ).toBe("1150000")
  })
})
