import * as shop from "@shared/api-contract/shop"
import { describe, expect, it } from "vitest"

import {
  chronological,
  complaintInput,
  contactInput,
  conversationHref,
  decodeRouteParam,
  evidenceInput,
  formatAverage,
  initialOf,
  isBigintId,
  nextCursorStack,
  notificationTargetHref,
  parseUrlList,
  previousCursorStack,
  ratingRows,
  readEngageError,
  remainingEvidenceSlots,
  validRating,
  validText,
} from "@/components/engage/engage-helpers"

const limits = {
  max: shop.shopOrderReviewsCreateProductReviewBodyImageUrlsMax,
  itemMax: shop.shopOrderReviewsCreateProductReviewBodyImageUrlsItemMax,
  pattern: shop.shopOrderReviewsCreateProductReviewBodyImageUrlsItemRegExp,
}

function axiosError(status: number, error?: object) {
  return { response: { status, data: error ? { error } : undefined } }
}

describe("readEngageError", () => {
  it("maps HTTP status to display kinds", () => {
    expect(readEngageError(axiosError(404)).kind).toBe("notOpen")
    expect(readEngageError(axiosError(401)).kind).toBe("unauthorized")
    expect(readEngageError(axiosError(500)).kind).toBe("other")
    expect(readEngageError(new Error("offline")).kind).toBe("network")
  })

  it("reads 409 conflicts with backend code and message", () => {
    expect(
      readEngageError(
        axiosError(409, {
          code: "EVIDENCE_LIMIT_EXCEEDED",
          message: "Vượt giới hạn",
        })
      )
    ).toEqual({
      kind: "conflict",
      status: 409,
      code: "EVIDENCE_LIMIT_EXCEEDED",
      message: "Vượt giới hạn",
    })
  })
})

describe("parseUrlList", () => {
  it("splits lines and commas, trims and removes duplicates", () => {
    expect(
      parseUrlList(
        " https://a.vn/1.jpg \n\n/media/2.png, https://a.vn/1.jpg",
        limits
      )
    ).toEqual({ ok: true, urls: ["https://a.vn/1.jpg", "/media/2.png"] })
  })

  it("rejects too many URLs", () => {
    const text = Array.from({ length: 7 }, (_, i) => `/img/${i}.jpg`).join("\n")
    expect(parseUrlList(text, limits)).toMatchObject({
      ok: false,
      reason: "tooMany",
    })
  })

  it("rejects http, protocol-relative and overlong URLs", () => {
    for (const url of [
      "http://a.vn/x.jpg",
      "//a.vn/x.jpg",
      `/${"a".repeat(300)}`,
    ])
      expect(parseUrlList(url, limits)).toMatchObject({
        ok: false,
        reason: "invalid",
      })
  })

  it("accepts an empty list", () => {
    expect(parseUrlList("  \n ", limits)).toEqual({ ok: true, urls: [] })
  })
})

describe("text and rating validation", () => {
  it("requires non-blank text within the limit", () => {
    expect(validText("  ", 10)).toBe(false)
    expect(validText(" ok ", 2)).toBe(true)
    expect(validText("abc", 2)).toBe(false)
  })

  it("accepts integer ratings from 1 to 5", () => {
    expect([0, 1, 5, 6, 2.5].map(validRating)).toEqual([
      false,
      true,
      true,
      false,
      false,
    ])
  })
})

describe("ratingRows", () => {
  it("orders from five to one star with rounded percentages", () => {
    expect(ratingRows({ one: 0, two: 1, three: 0, four: 1, five: 1 })).toEqual([
      { stars: 5, count: 1, percent: 33 },
      { stars: 4, count: 1, percent: 33 },
      { stars: 3, count: 0, percent: 0 },
      { stars: 2, count: 1, percent: 33 },
      { stars: 1, count: 0, percent: 0 },
    ])
  })

  it("returns zero percent without reviews", () => {
    expect(
      ratingRows({ one: 0, two: 0, three: 0, four: 0, five: 0 }).every(
        (row) => row.percent === 0
      )
    ).toBe(true)
  })
})

describe("formatting helpers", () => {
  it("formats averages with one decimal or null", () => {
    expect(formatAverage(4.86, "vi")).toBe("4,9")
    expect(formatAverage(null, "vi")).toBeNull()
  })

  it("takes the first letter of a name", () => {
    expect(initialOf(" minh ")).toBe("M")
    expect(initialOf("")).toBe("?")
  })
})

describe("cursor stack", () => {
  it("pushes and pops cursors but keeps the first page", () => {
    const stack = nextCursorStack([undefined], "c1")
    expect(stack).toEqual([undefined, "c1"])
    expect(previousCursorStack(stack)).toEqual([undefined])
    expect(previousCursorStack([undefined])).toEqual([undefined])
  })
})

describe("contactInput", () => {
  it("sends exactly one field and prefers productId", () => {
    expect(contactInput({ storeId: "1", productId: "2" })).toEqual({
      productId: "2",
    })
    expect(contactInput({ storeId: "1" })).toEqual({ storeId: "1" })
    expect(contactInput({})).toBeNull()
  })
})

describe("routes", () => {
  it("chọn hội thoại theo mã gian hàng, không theo id hội thoại", () => {
    expect(conversationHref("CHABC123")).toBe("/messages?shop=CHABC123")
    expect(decodeRouteParam("DS1%2D1")).toBe("DS1-1")
    expect(decodeRouteParam("%E0%A4%A")).toBe("%E0%A4%A")
  })

  it("dựng đích thông báo theo mã công khai của từng kind", () => {
    const target = (kind: string, code: string | null, name: string | null) =>
      notificationTargetHref({ kind, code, name })
    expect(target("order", "DS12", null)).toBe("/orders/DS12")
    expect(target("return", "DS12", null)).toBe("/orders/DS12")
    expect(target("review", "DS12", null)).toBe("/orders/DS12")
    expect(target("conversation", "CH5", "Nhà Gỗ")).toBe("/messages?shop=CH5")
    expect(target("case", "DS12-2", null)).toBe("/support/DS12-2")
    expect(target("product", "SP8", "Ghế đôn")).toBe("/products/ghe-don-SP8")
    expect(target("store", "CH9", "Đồ Gỗ Việt")).toBe("/stores/do-go-viet-CH9")
    // Thiếu tên vẫn mở được (slug rỗng → chỉ mã).
    expect(target("product", "SP8", null)).toBe("/products/SP8")
    // Thiếu mã hoặc kind không có màn hình người mua thì không có liên kết.
    expect(target("order", null, null)).toBeNull()
    expect(target("wallet", null, null)).toBeNull()
    expect(target("wallet", "X1", null)).toBeNull()
    expect(notificationTargetHref(null)).toBeNull()
  })
})

describe("evidence", () => {
  it("counts remaining URL slots across all entries", () => {
    expect(
      remainingEvidenceSlots([{ urls: ["a", "b"] }, { urls: ["c"] }])
    ).toBe(3)
    expect(remainingEvidenceSlots([{ urls: Array(8).fill("x") }])).toBe(0)
  })

  it("requires a note or at least one URL", () => {
    expect(evidenceInput({ note: " ", evidenceUrls: [] })).toBeNull()
    expect(evidenceInput({ note: " Ghi chú ", evidenceUrls: [] })).toEqual({
      note: "Ghi chú",
    })
    expect(evidenceInput({ note: "", evidenceUrls: ["/a"] })).toEqual({
      evidenceUrls: ["/a"],
    })
  })
})

describe("complaintInput", () => {
  it("trims fields and omits empty optional values", () => {
    expect(
      complaintInput({
        orderId: " 12 ",
        storeId: " ",
        content: " Hàng lỗi ",
        evidenceUrls: [],
      })
    ).toEqual({ orderId: "12", content: "Hàng lỗi" })
    expect(
      complaintInput({
        orderId: "12",
        storeId: "34",
        content: "x",
        evidenceUrls: ["/a"],
      })
    ).toEqual({
      orderId: "12",
      storeId: "34",
      content: "x",
      evidenceUrls: ["/a"],
    })
  })

  it("validates bigint ids", () => {
    expect(isBigintId(" 12 ")).toBe(true)
    expect(isBigintId("012")).toBe(false)
    expect(isBigintId("")).toBe(false)
  })
})

describe("chronological", () => {
  it("flattens newest-first pages into oldest-first order", () => {
    expect(chronological([{ items: [3, 2] }, { items: [1] }])).toEqual([
      1, 2, 3,
    ])
  })
})
