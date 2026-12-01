import type { NextRequest } from "next/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import { hasSessionCookie, isPreviewAuth } from "@/lib/session-cookie"

/**
 * Bản thay thế tối thiểu cho phần NextRequest mà cổng đọc; dựng NextRequest
 * thật sẽ kéo theo cả edge runtime chỉ để đọc cookie.
 */
function requestWithCookies(names: string[]): NextRequest {
  return {
    cookies: {
      getAll: () => names.map((name) => ({ name, value: "x" })),
    },
  } as unknown as NextRequest
}

describe("hasSessionCookie", () => {
  it("nhận cookie phiên người bán", () => {
    expect(hasSessionCookie(requestWithCookies(["anha-seller.session"]))).toBe(
      true
    )
  })

  it("nhận cookie có tiền tố __Secure-/__Host- khi chạy HTTPS", () => {
    expect(
      hasSessionCookie(requestWithCookies(["__Secure-anha-seller.session"]))
    ).toBe(true)
    expect(
      hasSessionCookie(requestWithCookies(["__Host-anha-seller.session"]))
    ).toBe(true)
  })

  // Cookie không tách theo cổng: phiên người mua trên localhost:3000 không được
  // mở cổng kênh người bán.
  it("bỏ qua cookie phiên người mua và Better Auth", () => {
    expect(
      hasSessionCookie(
        requestWithCookies([
          "anha-shop.session",
          "better-auth.session_token",
          "anha-seller.refresh",
        ])
      )
    ).toBe(false)
  })

  it("trả false khi không có cookie", () => {
    expect(hasSessionCookie(requestWithCookies([]))).toBe(false)
  })
})

describe("isPreviewAuth", () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("bật ngoài production khi PREVIEW_AUTH=1", () => {
    vi.stubEnv("PREVIEW_AUTH", "1")
    vi.stubEnv("NODE_ENV", "development")
    expect(isPreviewAuth()).toBe(true)
  })

  it("luôn tắt ở production dù PREVIEW_AUTH=1", () => {
    vi.stubEnv("PREVIEW_AUTH", "1")
    vi.stubEnv("NODE_ENV", "production")
    expect(isPreviewAuth()).toBe(false)
  })

  it("tắt khi không đặt cờ", () => {
    vi.stubEnv("PREVIEW_AUTH", undefined)
    vi.stubEnv("NODE_ENV", "development")
    expect(isPreviewAuth()).toBe(false)
  })
})
