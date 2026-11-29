import { describe, expect, it } from "vitest"

import {
  attemptKey,
  conflictQuote,
  isExpired,
  newIdempotencyKey,
  parseCheckoutSource,
  pickMethod,
  placeFingerprint,
  previewBody,
  quoteLineCount,
  shippingPending,
  storeNotesPayload,
  trustedPaymentUrl,
  vnpayParams,
} from "@/components/commerce/checkout-helpers"
import { readFailure } from "@/components/commerce/commerce-helpers"

const conflict = (data: unknown) =>
  readFailure({ response: { status: 409, data } })

describe("nguồn báo giá", () => {
  it("đọc dòng giỏ đã chọn, bỏ id sai và trùng", () => {
    expect(parseCheckoutSource({ items: "11,abc,12,11,0" })).toEqual({
      kind: "cart",
      cartItemIds: ["11", "12"],
    })
    expect(parseCheckoutSource({ items: "" })).toBeNull()
    expect(parseCheckoutSource({})).toBeNull()
    expect(parseCheckoutSource({ items: ["11"] })).toBeNull()
  })

  it("ưu tiên mua ngay hợp lệ và kiểm tra biên số lượng", () => {
    expect(parseCheckoutSource({ buyNow: "5:7:2", items: "11" })).toEqual({
      kind: "buyNow",
      productId: "5",
      variantId: "7",
      quantity: 2,
    })
    expect(parseCheckoutSource({ buyNow: "5:7:2147483647" })).toMatchObject({
      quantity: 2147483647,
    })
    expect(parseCheckoutSource({ buyNow: "5:7:2147483648" })).toBeNull()
    expect(parseCheckoutSource({ buyNow: "5:7:0" })).toBeNull()
    expect(parseCheckoutSource({ buyNow: "5:x:1", items: "11" })).toEqual({
      kind: "cart",
      cartItemIds: ["11"],
    })
  })

  it("dựng body preview one-of", () => {
    expect(previewBody({ kind: "cart", cartItemIds: ["1"] }, "9")).toEqual({
      cartItemIds: ["1"],
      addressId: "9",
    })
    expect(
      previewBody(
        { kind: "buyNow", productId: "5", variantId: "7", quantity: 3 },
        "9"
      )
    ).toEqual({
      buyNow: { productId: "5", variantId: "7", quantity: 3 },
      addressId: "9",
    })
  })
})

describe("đặt đơn", () => {
  it("giữ phương thức còn khả dụng, nếu không thì lấy phương thức đầu", () => {
    expect(pickMethod(["COD", "Vi"], "Vi")).toBe("Vi")
    expect(pickMethod(["COD", "QR"], "Vi")).toBe("COD")
    expect(pickMethod(["QR"], undefined)).toBe("QR")
    expect(pickMethod([], "COD")).toBeUndefined()
  })

  it("chỉ gửi ghi chú không rỗng của gian hàng trong báo giá", () => {
    expect(
      storeNotesPayload(
        { "1": "  Giao giờ hành chính ", "2": "  ", "3": "x" },
        [{ storeId: "1" }, { storeId: "2" }]
      )
    ).toEqual([{ storeId: "1", note: "Giao giờ hành chính" }])
    expect(
      storeNotesPayload({ "1": "a".repeat(600) }, [{ storeId: "1" }])[0]?.note
    ).toHaveLength(500)
  })

  it("dùng lại khóa khi payload không đổi và sinh khóa mới khi đổi", () => {
    let n = 0
    const generate = () => `key-${++n}-abcdefghijklmnop`
    const body = { checkoutId: "c1", paymentMethod: "COD" as const }
    const first = attemptKey(undefined, placeFingerprint(body), generate)
    const retry = attemptKey(first, placeFingerprint(body), generate)
    expect(retry).toBe(first)
    const changed = attemptKey(
      first,
      placeFingerprint({ ...body, checkoutId: "c2" }),
      generate
    )
    expect(changed.key).not.toBe(first.key)
    expect(
      placeFingerprint({
        ...body,
        storeNotes: [{ storeId: "1", note: "a" }],
      })
    ).not.toBe(placeFingerprint(body))
  })

  it("sinh khóa đúng ràng buộc Idempotency-Key", () => {
    expect(
      newIdempotencyKey(() => "123e4567-e89b-12d3-a456-426614174000")
    ).toBe("123e4567-e89b-12d3-a456-426614174000")
    expect(newIdempotencyKey(() => "ngắn")).toMatch(/^[A-Za-z0-9_-]{16,128}$/)
    expect(newIdempotencyKey()).toMatch(/^[A-Za-z0-9_-]{16,128}$/)
  })
})

describe("xung đột và hết hạn báo giá", () => {
  const quote = { checkoutId: "c2", groups: [], methods: ["COD"] }

  it("đọc báo giá mới trong 409 QuoteConflict", () => {
    expect(
      conflictQuote(conflict({ error: { code: "QUOTE_CHANGED" }, quote }))
    ).toBe(quote)
    expect(
      conflictQuote(
        conflict({ error: { code: "IDEMPOTENCY_KEY_REUSED" }, quote: null })
      )
    ).toBeNull()
    expect(
      conflictQuote(readFailure({ response: { status: 400, data: { quote } } }))
    ).toBeNull()
    expect(conflictQuote(conflict({ quote: { checkoutId: 1 } }))).toBeNull()
  })

  it("nhận biết CHECKOUT_EXPIRED", () => {
    expect(isExpired(conflict({ error: { code: "CHECKOUT_EXPIRED" } }))).toBe(
      true
    )
    expect(isExpired(conflict({ error: { code: "OUT_OF_STOCK" } }))).toBe(false)
  })

  it("phí giao 0 là chưa chốt và đếm dòng báo giá", () => {
    expect(shippingPending("0")).toBe(true)
    expect(shippingPending("120000")).toBe(false)
    expect(
      quoteLineCount({
        groups: [{ items: [{}, {}] }, { items: [{}] }],
      } as never)
    ).toBe(3)
  })
})

describe("VNPay", () => {
  it("chỉ tin URL sandbox VNPay", () => {
    expect(
      trustedPaymentUrl(
        "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?a=1"
      )?.origin
    ).toBe("https://sandbox.vnpayment.vn")
    expect(trustedPaymentUrl("https://evil.example/pay")).toBeNull()
    expect(trustedPaymentUrl("không phải url")).toBeNull()
    expect(trustedPaymentUrl(null)).toBeNull()
  })

  it("giữ nguyên mọi tham số vnp_* của Return URL", () => {
    expect(
      vnpayParams({
        vnp_TxnRef: "1",
        vnp_SecureHash: "abc",
        vnp_Extra: ["x", "y"],
        other: "bỏ",
        vnp_Missing: undefined,
      })
    ).toEqual({ vnp_TxnRef: "1", vnp_SecureHash: "abc", vnp_Extra: "x" })
  })
})
