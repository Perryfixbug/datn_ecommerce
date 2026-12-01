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
    request.cookies.has("anha-admin.session"),
  isPreviewAuth: () => false,
}))

import { proxy } from "@/proxy"

const signedIn = { headers: { cookie: "anha-admin.session=token" } }

// Hồi quy (checklist System Test 01/12/2026): đã đăng nhập thì không vào lại
// được trang đăng nhập/quên mật khẩu.
it("đưa người đã đăng nhập ra khỏi trang đăng nhập và quên mật khẩu", () => {
  for (const path of ["/login", "/forgot-password", "/en/login"]) {
    const response = proxy(
      new NextRequest(`http://localhost:3002${path}`, signedIn)
    )
    const prefix = path.startsWith("/en") ? "/en" : "/vi"
    expect(response.headers.get("location")).toBe(
      `http://localhost:3002${prefix}/dashboard`
    )
  }
})

it("quay về trang next an toàn, bỏ qua next trỏ ra ngoài", () => {
  const safe = proxy(
    new NextRequest(`http://localhost:3002/login?next=%2Fwallet`, signedIn)
  )
  expect(safe.headers.get("location")).toBe(`http://localhost:3002/vi/wallet`)
  const evil = proxy(
    new NextRequest(
      `http://localhost:3002/login?next=https%3A%2F%2Fevil.example`,
      signedIn
    )
  )
  expect(evil.headers.get("location")).toBe(
    `http://localhost:3002/vi/dashboard`
  )
})

it("khách chưa đăng nhập vẫn mở được trang đăng nhập", () => {
  const response = proxy(new NextRequest(`http://localhost:3002/login`))
  expect(response.headers.get("location")).toBeNull()
})
