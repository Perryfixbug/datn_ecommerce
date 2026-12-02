import { describe, expect, it } from "vitest"

import {
  apiErrorStatus,
  backgroundImage,
  clampQuantity,
  cycleIndex,
  formatPriceRange,
  formatRating,
  formatResponseRate,
  formatVnd,
  isDisplayableImage,
  loadFailureOf,
  normalizeSearch,
  safeInternalPath,
  searchActionFor,
  wholesaleUnitPrice,
} from "@/components/shop/shop-helpers"

describe("shop helpers", () => {
  it("định dạng giá VND và giữ nguyên chuỗi không hợp lệ", () => {
    expect(formatVnd("12490000").replace(/\s/g, " ")).toMatch(/12\.490\.000/)
    expect(formatVnd("abc")).toBe("abc")
  })

  it("chỉ chấp nhận ảnh http(s)", () => {
    expect(isDisplayableImage("https://cdn.example/a.png")).toBe(true)
    expect(isDisplayableImage("HTTP://cdn.example/a.png")).toBe(true)
    expect(isDisplayableImage("javascript:alert(1)")).toBe(false)
    // Ảnh seed nằm trong public/ (đường dẫn nội bộ) cũng hiển thị được.
    expect(isDisplayableImage("/anha-p-ghe-don-dem.jpg")).toBe(true)
    expect(isDisplayableImage("//evil.example/a.png")).toBe(false)
    expect(isDisplayableImage(null)).toBe(false)
    expect(isDisplayableImage(undefined)).toBe(false)
  })

  it("bọc URL ảnh trong chuỗi JSON", () => {
    expect(backgroundImage('https://a/b".png')).toBe(
      'url("https://a/b\\".png")'
    )
  })

  it("tạo đích tìm kiếm theo locale", () => {
    expect(searchActionFor("vi")).toBe("/search")
    expect(searchActionFor("en")).toBe("/en/search")
  })

  it("giới hạn số lượng theo tồn kho", () => {
    expect(clampQuantity(0, 5)).toBe(1)
    expect(clampQuantity(9, 5)).toBe(5)
    expect(clampQuantity(3.7, 5)).toBe(3)
    expect(clampQuantity(Number.NaN, 5)).toBe(1)
    expect(clampQuantity(4, 0)).toBe(1)
  })

  it("quay vòng chỉ số ảnh", () => {
    expect(cycleIndex(0, -1, 4)).toBe(3)
    expect(cycleIndex(3, 1, 4)).toBe(0)
    expect(cycleIndex(1, 1, 4)).toBe(2)
    expect(cycleIndex(0, 1, 0)).toBe(0)
  })

  it("chuẩn hóa từ khóa tìm kiếm", () => {
    expect(normalizeSearch("  ghế  ")).toBe("ghế")
    expect(normalizeSearch(["a", "b"])).toBe("")
    expect(normalizeSearch(undefined)).toBe("")
    expect(normalizeSearch("x".repeat(120))).toHaveLength(100)
  })

  it("hiển thị khoảng giá khi giá cao hơn giá thấp nhất", () => {
    const plain = (value: string) => value.replace(/\s/g, " ")
    expect(plain(formatPriceRange("100000", "100000"))).toMatch(/^100\.000/)
    expect(plain(formatPriceRange("100000", "250000"))).toMatch(
      /100\.000.*–.*250\.000/
    )
    expect(plain(formatPriceRange("300000", "200000"))).not.toContain("–")
    expect(formatVnd(12n)).toMatch(/12/)
  })

  it("phân loại lỗi tải theo mã HTTP", () => {
    const failure = (status: number) => ({ response: { status } })
    expect(apiErrorStatus(failure(404))).toBe(404)
    expect(apiErrorStatus(new Error("network"))).toBeUndefined()
    expect(apiErrorStatus(null)).toBeUndefined()
    expect(loadFailureOf(failure(404))).toBe("unavailable")
    expect(loadFailureOf(failure(401))).toBe("unauthorized")
    expect(loadFailureOf(failure(500))).toBe("error")
    expect(loadFailureOf(new Error("timeout"))).toBe("error")
  })

  it("định dạng điểm đánh giá và tỷ lệ phản hồi, null khi thiếu dữ liệu", () => {
    expect(formatRating(4.86)).toBe("4.9")
    expect(formatRating(5)).toBe("5.0")
    expect(formatRating(null)).toBeNull()
    expect(formatResponseRate(97.6)).toBe("98%")
    expect(formatResponseRate(null)).toBeNull()
  })

  it("chỉ nhận đường dẫn nội bộ cho banner trang chủ", () => {
    expect(safeInternalPath("/search?categoryId=1")).toBe(
      "/search?categoryId=1"
    )
    expect(safeInternalPath("//evil.example")).toBeNull()
    expect(safeInternalPath("/\\evil.example")).toBeNull()
    expect(safeInternalPath("https://evil.example")).toBeNull()
    expect(safeInternalPath(null)).toBeNull()
  })

  it("chọn đơn giá theo bậc giá sỉ khớp số lượng", () => {
    const tiers = [
      { minQuantity: 5, maxQuantity: 9, unitPrice: "900" },
      { minQuantity: 10, unitPrice: "800" },
    ]
    expect(wholesaleUnitPrice("1000", tiers, 1)).toBe("1000")
    expect(wholesaleUnitPrice("1000", tiers, 5)).toBe("900")
    expect(wholesaleUnitPrice("1000", tiers, 9)).toBe("900")
    expect(wholesaleUnitPrice("1000", tiers, 10)).toBe("800")
    expect(wholesaleUnitPrice("1000", tiers, 500)).toBe("800")
    expect(wholesaleUnitPrice("1000", [], 50)).toBe("1000")
  })
})
