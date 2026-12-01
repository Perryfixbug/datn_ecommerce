import { describe, expect, it } from "vitest"

import { forwardsAccessToken, isPublicPath } from "@/lib/proxy-access"

const seg = (path: string) => path.split("/")

describe("isPublicPath", () => {
  it("cho khách đăng ký và khôi phục mật khẩu người bán", () => {
    for (const path of [
      "v1/seller/auth/register",
      "v1/seller/auth/password-recovery",
      "v1/seller/auth/password-reset",
    ]) {
      expect(isPublicPath(seg(path), "POST")).toBe(true)
    }
  })

  it("không mở đăng ký/khôi phục của người mua và mọi GET", () => {
    expect(isPublicPath(seg("v1/auth/register"), "POST")).toBe(false)
    expect(isPublicPath(seg("v1/auth/password-recovery"), "POST")).toBe(false)
    expect(isPublicPath(seg("v1/products"), "GET")).toBe(false)
    expect(isPublicPath(seg("v1/homepage"), "GET")).toBe(false)
  })

  it("chặn mọi đường dẫn kênh người bán khi chưa đăng nhập", () => {
    expect(isPublicPath(seg("v1/seller/stores"), "GET")).toBe(false)
    expect(isPublicPath(seg("v1/seller/stores"), "POST")).toBe(false)
    expect(isPublicPath(seg("v1/auth/logout"), "POST")).toBe(false)
    expect(isPublicPath(seg("seller/auth/register"), "POST")).toBe(false)
  })
})

describe("forwardsAccessToken", () => {
  it("gắn token cho nhóm kênh người bán", () => {
    expect(forwardsAccessToken(seg("v1/seller/stores"))).toBe(true)
    expect(forwardsAccessToken(seg("v1/seller/stores/7/products"))).toBe(true)
  })

  it("không gắn token cho nhóm của người mua hoặc đường dẫn lạ", () => {
    for (const scope of ["cart", "orders", "me", "homepage", "auth"]) {
      expect(forwardsAccessToken(["v1", scope])).toBe(false)
    }
    expect(forwardsAccessToken(["seller"])).toBe(false)
  })

  it("danh mục địa chính cho form tạo cửa hàng: cần phiên, không gắn token", () => {
    // Người bán đã đăng nhập qua cổng cookie; API địa chính công khai nên
    // không cần (và không được nhận) access token của người bán.
    const provinces = seg("v1/locations/provinces")
    const wards = seg("v1/locations/provinces/01/wards")
    expect(isPublicPath(provinces, "GET")).toBe(false)
    expect(forwardsAccessToken(provinces)).toBe(false)
    expect(forwardsAccessToken(wards)).toBe(false)
  })
})

describe("xin chữ ký tải ảnh/video", () => {
  it("cần phiên người bán và gắn access token", () => {
    const signature = seg("v1/uploads/signature")
    expect(isPublicPath(signature, "POST")).toBe(false)
    expect(forwardsAccessToken(signature)).toBe(true)
  })

  it("không gắn token cho đường dẫn upload thiếu tiền tố v1", () => {
    expect(forwardsAccessToken(seg("uploads/signature"))).toBe(false)
  })
})
