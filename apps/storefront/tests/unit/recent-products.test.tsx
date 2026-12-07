import { render } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const recordView = vi.hoisted(() => vi.fn())
vi.mock("@shared/api-client/shop", () => ({
  publicProductsRecordProductView: recordView,
}))

import { ProductViewTracker } from "@/components/shop/product-view-tracker"
import {
  mergeContextProducts,
  parseRecentProducts,
  pushRecentProduct,
  readRecentProducts,
  RECENT_PRODUCTS_MAX,
  recentProductsCookie,
  recentProductsParam,
  rememberRecentProduct,
} from "@/lib/recent-products"

function clearCookie() {
  document.cookie = `${recentProductsCookie}=; Path=/; Max-Age=0`
}

describe("danh sách sản phẩm vừa xem", () => {
  beforeEach(clearCookie)
  afterEach(() => {
    clearCookie()
    recordView.mockReset()
  })

  it("chỉ nhận ID số, bỏ trùng và giới hạn độ dài", () => {
    expect(parseRecentProducts(undefined)).toEqual([])
    expect(parseRecentProducts("3%2C1%2Cabc%2C3%2C%2C2")).toEqual([
      "3",
      "1",
      "2",
    ])
    const many = Array.from({ length: 30 }, (_, index) => String(index + 1))
    expect(parseRecentProducts(many.join(","))).toHaveLength(
      RECENT_PRODUCTS_MAX
    )
  })

  it("đưa sản phẩm mới xem lên đầu và bỏ ID không hợp lệ", () => {
    expect(pushRecentProduct(["1", "2"], "2")).toEqual(["2", "1"])
    expect(pushRecentProduct(["1"], "x")).toEqual(["1"])
    expect(recentProductsParam([])).toBeUndefined()
    expect(recentProductsParam(["2", "1"])).toBe("2,1")
  })

  it("ghép sản phẩm trong giỏ trước sản phẩm vừa xem, bỏ trùng và giới hạn", () => {
    expect(mergeContextProducts(["5", "7"], ["7", "1", "x"])).toEqual([
      "5",
      "7",
      "1",
    ])
    const many = Array.from({ length: 30 }, (_, index) => String(index + 1))
    expect(mergeContextProducts(many, ["99"])).toHaveLength(RECENT_PRODUCTS_MAX)
    expect(mergeContextProducts([], [])).toEqual([])
  })

  it("ghi cookie và đọc lại theo thứ tự mới nhất trước", () => {
    rememberRecentProduct("10")
    rememberRecentProduct("11")
    rememberRecentProduct("10")
    expect(readRecentProducts()).toEqual(["10", "11"])
    expect(readRecentProducts("a=1; " + recentProductsCookie + "=5")).toEqual([
      "5",
    ])
  })

  it("tracker lưu lượt xem và bỏ qua lỗi API", async () => {
    recordView.mockRejectedValue(new Error("offline"))
    render(<ProductViewTracker productId="42" />)
    expect(readRecentProducts()).toEqual(["42"])
    expect(recordView).toHaveBeenCalledWith("42")
    await Promise.resolve()
  })
})
