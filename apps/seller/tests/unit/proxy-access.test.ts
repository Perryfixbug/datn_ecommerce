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
})
