// @vitest-environment node
import { expect, it, vi } from "vitest"
import { NextRequest, NextResponse } from "next/server"

vi.mock("next-intl/middleware", () => ({
  default: () => (request: NextRequest) =>
    NextResponse.rewrite(
      new URL(`/vi${request.nextUrl.pathname}`, request.url)
    ),
}))

vi.mock("@/lib/session-cookie", () => ({
  hasSessionCookie: (request: NextRequest) =>
    request.cookies.has("anha-seller.session"),
  isPreviewAuth: () => false,
}))

import { proxy } from "@/proxy"

const signedIn = { headers: { cookie: "anha-seller.session=token" } }

// Hồi quy (checklist System Test 01/12/2026): đã đăng nhập thì không vào lại
// được trang đăng nhập/quên mật khẩu.
it("đưa người đã đăng nhập ra khỏi trang đăng nhập và quên mật khẩu", () => {
  for (const path of ["/login", "/forgot-password", "/en/login"]) {
    const response = proxy(
      new NextRequest(`http://localhost:3001${path}`, signedIn)
    )
    const prefix = path.startsWith("/en") ? "/en" : "/vi"
    expect(response.headers.get("location")).toBe(
      `http://localhost:3001${prefix}`
    )
  }
})

it("quay về trang next an toàn, bỏ qua next trỏ ra ngoài", () => {
  const safe = proxy(
    new NextRequest(`http://localhost:3001/login?next=%2Fwallet`, signedIn)
  )
  expect(safe.headers.get("location")).toBe(`http://localhost:3001/vi/wallet`)
  const evil = proxy(
    new NextRequest(
      `http://localhost:3001/login?next=https%3A%2F%2Fevil.example`,
      signedIn
    )
  )
  expect(evil.headers.get("location")).toBe(`http://localhost:3001/vi`)
})

it("khách chưa đăng nhập vẫn mở được trang đăng nhập", () => {
  const response = proxy(new NextRequest(`http://localhost:3001/login`))
  expect(response.headers.get("location")).toBeNull()
})

// Lỗi sheet (chọn cửa hàng): cửa hàng đang chọn lưu trong cookie phiên, liên
// kết cũ/thông báo còn `?store=` được chuyển về URL sạch và ghi cookie.
it("ghi cửa hàng từ ?store= vào cookie phiên rồi bỏ tham số khỏi URL", () => {
  const response = proxy(
    new NextRequest(
      `http://localhost:3001/vi/orders?store=8&status=DangGiao`,
      signedIn
    )
  )
  expect(response.headers.get("location")).toBe(
    `http://localhost:3001/vi/orders?status=DangGiao`
  )
  const cookie = response.cookies.get("anha-seller.store")
  expect(cookie?.value).toBe("8")
  // Cookie phiên: không có hạn, mất khi đóng trình duyệt.
  expect(cookie?.maxAge).toBeUndefined()
  expect(cookie?.expires).toBeUndefined()
})

it("bỏ ?store= không hợp lệ mà không ghi cookie", () => {
  const response = proxy(
    new NextRequest(`http://localhost:3001/vi/orders?store=abc`, signedIn)
  )
  expect(response.headers.get("location")).toBe(
    `http://localhost:3001/vi/orders`
  )
  expect(response.cookies.get("anha-seller.store")).toBeUndefined()
})
