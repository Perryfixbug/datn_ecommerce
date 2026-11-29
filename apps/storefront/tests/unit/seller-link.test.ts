import { describe, expect, it, vi } from "vitest"

// `lib/env` kiểm tra biến client ngay khi import; đặt URL ứng dụng trước khi
// module được nạp (vi.hoisted chạy trước các import).
vi.hoisted(() => {
  process.env.NEXT_PUBLIC_APP_URL ??= "http://localhost:3000"
})

import { sellerAppHref } from "@/lib/seller-link"

// Biến NEXT_PUBLIC_SELLER_URL không đặt trong test nên dùng mặc định
// http://localhost:3001.
describe("sellerAppHref", () => {
  it("không thêm tiền tố cho ngôn ngữ mặc định", () => {
    expect(sellerAppHref("/login", "vi")).toBe("http://localhost:3001/login")
    expect(sellerAppHref("/")).toBe("http://localhost:3001/")
  })

  it("thêm tiền tố locale khác mặc định", () => {
    expect(sellerAppHref("/register", "en")).toBe(
      "http://localhost:3001/en/register"
    )
    expect(sellerAppHref("/", "en")).toBe("http://localhost:3001/en")
  })
})
