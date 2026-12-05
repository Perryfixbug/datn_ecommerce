import { describe, expect, it } from "vitest"

import { forwardsAccessToken, isPublicPath } from "@/lib/proxy-access"

const seg = (path: string) => path.split("/")

describe("isPublicPath", () => {
  it("cho khách đọc catalog, tìm kiếm, trang shop và địa chính", () => {
    for (const path of [
      "v1/homepage",
      "v1/categories",
      "v1/products",
      "v1/products/12/variants/3",
      "v1/products/12/reviews",
      "v1/search/stores",
      "v1/stores/9/products",
      "v1/locations/provinces/01/wards",
      "v1/livestreams",
      "v1/livestreams/77/comments",
      "v1/short-videos",
      "v1/short-videos/700",
    ]) {
      expect(isPublicPath(seg(path), "GET")).toBe(true)
    }
  })

  it("cho khách đăng ký và khôi phục mật khẩu người mua", () => {
    for (const path of [
      "v1/auth/register",
      "v1/auth/password-recovery",
      "v1/auth/password-reset",
    ]) {
      expect(isPublicPath(seg(path), "POST")).toBe(true)
    }
  })

  // Đăng ký/khôi phục người bán thuộc apps/seller, không mở qua proxy storefront.
  it("không mở đăng ký và khôi phục mật khẩu người bán", () => {
    for (const path of [
      "v1/seller/auth/register",
      "v1/seller/auth/password-recovery",
      "v1/seller/auth/password-reset",
    ]) {
      expect(isPublicPath(seg(path), "POST")).toBe(false)
    }
  })

  it("chặn ghi vào nhóm công khai và mọi đường dẫn tài khoản", () => {
    expect(isPublicPath(seg("v1/products"), "POST")).toBe(false)
    expect(isPublicPath(seg("v1/cart"), "GET")).toBe(false)
    expect(isPublicPath(seg("v1/orders"), "GET")).toBe(false)
    expect(isPublicPath(seg("v1/seller/stores"), "GET")).toBe(false)
    expect(isPublicPath(seg("v1/auth/logout"), "POST")).toBe(false)
    // Gửi bình luận livestream cần phiên.
    expect(isPublicPath(seg("v1/livestreams/77/comments"), "POST")).toBe(false)
    expect(isPublicPath(seg("homepage"), "GET")).toBe(false)
  })
})

describe("forwardsAccessToken", () => {
  it("gắn token cho nhóm tài khoản, kể cả tin nhắn và hỗ trợ", () => {
    for (const scope of [
      "cart",
      "checkout",
      "orders",
      "me",
      "notifications",
      "wallet",
      "conversations",
      "support",
      "reports",
      "complaints",
      "uploads",
      "livestreams",
    ]) {
      expect(forwardsAccessToken(["v1", scope])).toBe(true)
    }
  })

  it("không gắn token cho GET công khai", () => {
    expect(forwardsAccessToken(seg("v1/products/recommendations"))).toBe(false)
    expect(forwardsAccessToken(seg("v1/homepage"))).toBe(false)
  })

  it("không gắn token phiên người mua cho endpoint kênh người bán", () => {
    expect(forwardsAccessToken(seg("v1/seller/stores"))).toBe(false)
  })
})

describe("xin chữ ký tải ảnh", () => {
  it("cần phiên người mua và gắn access token", () => {
    const signature = seg("v1/uploads/signature")
    expect(isPublicPath(signature, "POST")).toBe(false)
    expect(forwardsAccessToken(signature)).toBe(true)
  })
})
