import { describe, expect, it } from "vitest"

import {
  autoReplyInput,
  disputeHref,
  disputeOutcomeTone,
  disputeStatusTone,
  evidencePartyTone,
  isDisputeId,
  messagesQuery,
  notificationTypeTone,
  parseDisputeStatus,
  parseReviewFilters,
  patchReviewFilters,
  responseRateTone,
  reviewFilterQuery,
  reviewListParams,
  reviewProductOptions,
  sellerNotificationHref,
} from "@/components/seller-engage/seller-engage-helpers"

describe("bộ lọc đánh giá", () => {
  it("đọc giá trị hợp lệ và bỏ giá trị sai", () => {
    expect(
      parseReviewFilters({
        kind: "product",
        rating: "4",
        replied: "false",
        product: "30",
      })
    ).toEqual({ kind: "product", rating: 4, replied: false, productId: "30" })
    expect(
      parseReviewFilters({ kind: "x", rating: "6", replied: "1", product: "0" })
    ).toEqual({})
    expect(parseReviewFilters({ rating: "2.5", replied: "true" })).toEqual({
      replied: true,
    })
  })

  it("bỏ lọc sản phẩm khi xem đánh giá cửa hàng", () => {
    expect(parseReviewFilters({ kind: "store", product: "30" })).toEqual({
      kind: "store",
    })
    expect(
      patchReviewFilters({ productId: "30", rating: 5 }, { kind: "store" })
    ).toEqual({ kind: "store", rating: 5 })
    expect(
      patchReviewFilters({ kind: "product", rating: 5 }, { rating: undefined })
    ).toEqual({ kind: "product" })
  })

  it("tạo tham số API và query URL giữ cửa hàng", () => {
    const filters = { kind: "product" as const, replied: false, productId: "9" }
    expect(reviewListParams(filters, 10, "c1")).toEqual({
      limit: 10,
      cursor: "c1",
      kind: "product",
      replied: false,
      productId: "9",
    })
    expect(reviewListParams({}, 10)).toEqual({ limit: 10 })
    expect(reviewFilterQuery("7", { ...filters, rating: 3 })).toEqual({
      store: "7",
      kind: "product",
      rating: "3",
      replied: "false",
      product: "9",
    })
    expect(reviewFilterQuery("7", { kind: "store", productId: "9" })).toEqual({
      store: "7",
      kind: "store",
    })
  })

  it("gom lựa chọn sản phẩm không trùng, giữ sản phẩm đang lọc", () => {
    expect(
      reviewProductOptions(
        [
          { productId: "1", productName: "Ghế" },
          { productId: null, productName: null },
          { productId: "1", productName: "Ghế" },
          { productId: "2", productName: null },
        ],
        { productId: "5" }
      )
    ).toEqual([
      { productId: "5", name: "#5" },
      { productId: "1", name: "Ghế" },
      { productId: "2", name: "#2" },
    ])
  })
})

describe("tin nhắn", () => {
  it("màu tỷ lệ phản hồi theo ngưỡng, null trung tính", () => {
    expect(responseRateTone(null)).toBe("neutral")
    expect(responseRateTone(80)).toBe("green")
    expect(responseRateTone(79)).toBe("amber")
    expect(responseRateTone(50)).toBe("amber")
    expect(responseRateTone(0)).toBe("red")
  })

  it("trả lời tự động bắt buộc nội dung khi bật, giữ nội dung khi tắt", () => {
    expect(autoReplyInput(true, "  ", 10)).toEqual({
      ok: false,
      error: "required",
    })
    expect(autoReplyInput(true, "x".repeat(11), 10)).toEqual({
      ok: false,
      error: "tooLong",
    })
    expect(autoReplyInput(true, " Chào ", 10)).toEqual({
      ok: true,
      value: { enabled: true, message: "Chào" },
    })
    expect(autoReplyInput(false, "", 10)).toEqual({
      ok: true,
      value: { enabled: false },
    })
    expect(autoReplyInput(false, "Giữ", 10)).toEqual({
      ok: true,
      value: { enabled: false, message: "Giữ" },
    })
  })

  it("query trang tin nhắn", () => {
    expect(messagesQuery("7")).toEqual({ store: "7" })
    expect(messagesQuery("7", "3:7")).toEqual({ store: "7", c: "3:7" })
  })
})

describe("đích thông báo", () => {
  it("điều hướng theo kind và định dạng id", () => {
    expect(
      sellerNotificationHref(
        { kind: "order", id: "41:7", code: null, name: null },
        null
      )
    ).toEqual({ pathname: "/orders/41", query: { store: "7" } })
    expect(
      sellerNotificationHref(
        { kind: "order", id: "41", code: null, name: null },
        "7"
      )
    ).toBeNull()
    expect(
      sellerNotificationHref(
        { kind: "case", id: "dispute:41:7", code: null, name: null },
        null
      )
    ).toEqual({
      pathname: "/disputes/dispute%3A41%3A7",
      query: { store: "7" },
    })
    expect(
      sellerNotificationHref(
        { kind: "case", id: "report:1", code: null, name: null },
        "7"
      )
    ).toBeNull()
    expect(
      sellerNotificationHref(
        { kind: "conversation", id: "3:7", code: null, name: null },
        null
      )
    ).toEqual({ pathname: "/messages", query: { store: "7", c: "3:7" } })
    expect(
      sellerNotificationHref(
        { kind: "conversation", id: "bad", code: null, name: null },
        "7"
      )
    ).toBeNull()
    expect(
      sellerNotificationHref(
        { kind: "review", id: "1", code: null, name: null },
        "7"
      )
    ).toEqual({
      pathname: "/reviews",
      query: { store: "7" },
    })
    expect(
      sellerNotificationHref(
        { kind: "return", id: "1", code: null, name: null },
        "7"
      )
    ).toEqual({
      pathname: "/returns",
      query: { store: "7" },
    })
    expect(
      sellerNotificationHref(
        { kind: "wallet", id: "1", code: null, name: null },
        "7"
      )
    ).toEqual({
      pathname: "/wallet",
      query: { store: "7" },
    })
    expect(
      sellerNotificationHref(
        { kind: "product", id: "30", code: null, name: null },
        "7"
      )
    ).toEqual({
      pathname: "/products/30",
      query: { store: "7" },
    })
    expect(
      sellerNotificationHref(
        { kind: "product", id: "x", code: null, name: null },
        "7"
      )
    ).toBeNull()
    expect(
      sellerNotificationHref(
        { kind: "store", id: "8", code: null, name: null },
        null
      )
    ).toEqual({
      pathname: "/store",
      query: { store: "8" },
    })
    // Thiếu cửa hàng thì không đoán đích.
    expect(
      sellerNotificationHref(
        { kind: "review", id: "1", code: null, name: null },
        null
      )
    ).toBeNull()
    expect(sellerNotificationHref(null, "7")).toBeNull()
  })

  it("màu loại thông báo", () => {
    expect(notificationTypeTone("TranhChap")).toBe("red")
    expect(notificationTypeTone("HeThong")).toBe("neutral")
  })
})

describe("tranh chấp hoàn hàng", () => {
  it("kiểm tra ID, đường dẫn và trạng thái lọc", () => {
    expect(isDisputeId("dispute:41:7")).toBe(true)
    expect(isDisputeId("complaint:1")).toBe(false)
    expect(disputeHref("dispute:41:7", "7")).toEqual({
      pathname: "/disputes/dispute%3A41%3A7",
      query: { store: "7" },
    })
    expect(parseDisputeStatus({ status: "ChoXuLy" })).toBe("ChoXuLy")
    expect(parseDisputeStatus({ status: "Khac" })).toBeUndefined()
  })

  it("màu trạng thái, kết quả và bên gửi", () => {
    expect(disputeStatusTone("ChoXuLy")).toBe("amber")
    expect(disputeOutcomeTone("NguoiBanThang")).toBe("green")
    expect(disputeOutcomeTone("NguoiMuaThang")).toBe("red")
    expect(evidencePartyTone("NhanVien")).toBe("neutral")
  })
})
