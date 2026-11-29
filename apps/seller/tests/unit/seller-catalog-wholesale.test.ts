import { describe, expect, it } from "vitest"

import {
  normalizePrice,
  parsePrice,
  parseQuantity,
  tiersToRows,
  validateWholesaleTiers,
} from "@/components/seller-catalog/wholesale-tiers"

const row = (minQuantity: string, maxQuantity: string, unitPrice: string) => ({
  minQuantity,
  maxQuantity,
  unitPrice,
})

describe("giá và số lượng", () => {
  it("bỏ dấu phân cách hàng nghìn khi đọc giá", () => {
    expect(normalizePrice("4.290.000 ₫")).toBe("4290000")
    expect(parsePrice("4.290.000")).toBe("4290000")
    expect(parsePrice("0")).toBe("0")
    expect(parsePrice("012")).toBeNull()
    expect(parsePrice("-5")).toBeNull()
    expect(parsePrice("abc")).toBeNull()
  })

  it("chỉ nhận số lượng nguyên dương", () => {
    expect(parseQuantity("10")).toBe(10)
    expect(parseQuantity("0")).toBeNull()
    expect(parseQuantity("1.5")).toBeNull()
    expect(parseQuantity("")).toBeNull()
  })
})

describe("validateWholesaleTiers", () => {
  it("sắp xếp và trả bậc hợp lệ, bậc cuối có thể không giới hạn", () => {
    const result = validateWholesaleTiers(
      [row("10", "", "3.900.000"), row("2", "9", "4.100.000")],
      "4290000"
    )
    expect(result).toEqual({
      ok: true,
      tiers: [
        { minQuantity: 2, maxQuantity: 9, unitPrice: "4100000" },
        { minQuantity: 10, unitPrice: "3900000" },
      ],
    })
  })

  it("cho phép xóa toàn bộ bậc", () => {
    expect(validateWholesaleTiers([], "100")).toEqual({ ok: true, tiers: [] })
  })

  it("báo khoảng số lượng chồng nhau", () => {
    const result = validateWholesaleTiers(
      [row("2", "10", "90"), row("10", "20", "80")],
      "100"
    )
    expect(result).toEqual({
      ok: false,
      errors: { "1.minQuantity": "overlap" },
    })
  })

  it("chỉ bậc cuối được để trống số lượng đến", () => {
    const result = validateWholesaleTiers(
      [row("2", "", "90"), row("10", "20", "80")],
      "100"
    )
    expect(result).toEqual({
      ok: false,
      errors: { "0.maxQuantity": "openEndedNotLast" },
    })
  })

  it("giá sỉ phải thấp hơn giá lẻ", () => {
    const result = validateWholesaleTiers(
      [row("2", "5", "100"), row("6", "", "120")],
      "100"
    )
    expect(result).toEqual({
      ok: false,
      errors: {
        "0.unitPrice": "wholesaleNotLower",
        "1.unitPrice": "wholesaleNotLower",
      },
    })
  })

  it("báo trường thiếu, sai định dạng và đến < từ", () => {
    const result = validateWholesaleTiers(
      [row("", "x", ""), row("5", "3", "1,5a")],
      "100"
    )
    expect(result).toEqual({
      ok: false,
      errors: {
        "0.minQuantity": "required",
        "0.maxQuantity": "quantityInvalid",
        "0.unitPrice": "required",
        "1.maxQuantity": "maxBelowMin",
        "1.unitPrice": "priceInvalid",
      },
    })
  })

  it("giới hạn số bậc", () => {
    const rows = Array.from({ length: 51 }, (_, i) =>
      row(String(i * 2 + 1), String(i * 2 + 2), "1")
    )
    expect(validateWholesaleTiers(rows, "100")).toEqual({
      ok: false,
      errors: { tiers: "tooMany" },
    })
  })

  it("chuyển bậc từ API sang dòng form", () => {
    expect(
      tiersToRows([
        { minQuantity: 2, maxQuantity: 5, unitPrice: "90" },
        { minQuantity: 6, unitPrice: "80" },
      ])
    ).toEqual([row("2", "5", "90"), row("6", "", "80")])
  })
})
