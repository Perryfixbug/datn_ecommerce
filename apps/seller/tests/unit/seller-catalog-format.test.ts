import { describe, expect, it } from "vitest"

import {
  formatPrice,
  formatPriceRange,
  getApiError,
  moderationBadge,
  parseId,
  parseProductTab,
  priceRange,
  productBadge,
  stockLevel,
  tabParams,
} from "@/components/seller-catalog/catalog-format"

describe("catalog-format", () => {
  it("đọc mã cửa hàng/sản phẩm hợp lệ từ query", () => {
    expect(parseId("12")).toBe("12")
    expect(parseId(["7", "8"])).toBe("7")
    expect(parseId("0")).toBeNull()
    expect(parseId("abc")).toBeNull()
    expect(parseId(undefined)).toBeNull()
  })

  it("phân loại tồn kho và nhãn trạng thái", () => {
    expect(stockLevel(0)).toBe("out")
    expect(stockLevel(3)).toBe("low")
    expect(stockLevel(27)).toBe("ok")
    expect(productBadge({ status: "Hien", stock: 27 })).toEqual({
      key: "selling",
      tone: "green",
    })
    expect(productBadge({ status: "Hien", stock: 4 }).key).toBe("lowStock")
    expect(productBadge({ status: "Hien", stock: 0 }).key).toBe("outOfStock")
    expect(productBadge({ status: "An", stock: 10 }).key).toBe("hidden")
    expect(productBadge({ status: "Khoa", stock: 10 }).key).toBe("locked")
    expect(moderationBadge("DaDuyet")).toBeNull()
    expect(moderationBadge("ChoDuyet")).toEqual({
      key: "ChoDuyet",
      tone: "amber",
    })
    expect(moderationBadge("TuChoi")?.tone).toBe("red")
  })

  it("ánh xạ tab sang tham số API", () => {
    expect(parseProductTab("hidden")).toBe("hidden")
    expect(parseProductTab("x")).toBe("all")
    expect(tabParams("all")).toEqual({})
    expect(tabParams("selling")).toEqual({ status: "Hien", inStock: "true" })
    expect(tabParams("outOfStock")).toEqual({ inStock: "false" })
    expect(tabParams("hidden")).toEqual({ status: "An" })
    expect(tabParams("locked")).toEqual({ status: "Khoa" })
  })

  it("định dạng giá và khoảng giá", () => {
    expect(formatPrice("4290000")).toBe("4.290.000₫")
    expect(formatPrice("x")).toBe("x")
    expect(priceRange([])).toBeNull()
    const range = priceRange([{ price: "4490000" }, { price: "4290000" }])
    expect(range).toEqual({ min: "4290000", max: "4490000" })
    expect(formatPriceRange(range!)).toBe("4.290.000–4.490.000₫")
    expect(formatPriceRange({ min: "5", max: "5" })).toBe("5₫")
  })

  it("đọc lỗi API theo CommonErrorResponse", () => {
    expect(getApiError(new Error("x"))).toEqual({
      status: null,
      message: null,
      fields: {},
    })
    expect(
      getApiError({
        response: {
          status: 422,
          data: {
            error: {
              code: "VALIDATION",
              message: "Dữ liệu không hợp lệ",
              details: [
                { field: "name", code: "x", message: "Bắt buộc" },
                null,
              ],
            },
          },
        },
      })
    ).toEqual({
      status: 422,
      message: "Dữ liệu không hợp lệ",
      fields: { name: "Bắt buộc" },
    })
    expect(getApiError({ response: { status: 404, data: "" } }).status).toBe(
      404
    )
  })
})
