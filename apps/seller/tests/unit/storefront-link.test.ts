import { describe, expect, it, vi } from "vitest"

// `lib/env` kiểm tra biến client ngay khi import; đặt URL ứng dụng trước khi
// module được nạp (vi.hoisted chạy trước các import).
vi.hoisted(() => {
  process.env.NEXT_PUBLIC_APP_URL ??= "http://localhost:3001"
})

import { storefrontHref } from "@/lib/storefront-link"

// Biến NEXT_PUBLIC_STOREFRONT_URL không đặt trong test nên dùng mặc định
// http://localhost:3000.
describe("storefrontHref", () => {
  it("không thêm tiền tố cho ngôn ngữ mặc định", () => {
    expect(storefrontHref("/products/12", "vi")).toBe(
      "http://localhost:3000/products/12"
    )
    expect(storefrontHref("/login")).toBe("http://localhost:3000/login")
  })

  it("thêm tiền tố locale khác mặc định", () => {
    expect(storefrontHref("/products/12", "en")).toBe(
      "http://localhost:3000/en/products/12"
    )
  })

  it("trang chủ của locale khác mặc định không có dấu / thừa", () => {
    expect(storefrontHref("/", "en")).toBe("http://localhost:3000/en")
    expect(storefrontHref("/", "vi")).toBe("http://localhost:3000/")
  })
})
