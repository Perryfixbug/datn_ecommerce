// @vitest-environment node
import { expect, it, vi } from "vitest"
import { NextRequest, NextResponse } from "next/server"

vi.mock("next-intl/middleware", () => ({
  default: () => (request: NextRequest) =>
    NextResponse.rewrite(
      new URL(`/vi${request.nextUrl.pathname}`, request.url),
      {
        request: { headers: request.headers },
      }
    ),
}))

vi.mock("@/lib/session-cookie", () => ({
  hasSessionCookie: (request: NextRequest) =>
    request.cookies.has("anha-admin.session"),
  isPreviewAuth: () => false,
}))

import { config, proxy } from "@/proxy"

it("keeps locale rewrite for an authenticated navigation", () => {
  const response = proxy(
    new NextRequest("http://localhost:3002/dashboard", {
      headers: { cookie: "anha-admin.session=token" },
    })
  )
  expect(response.headers.get("x-middleware-rewrite")).toContain(
    "/vi/dashboard"
  )
  expect(response.headers.get("x-middleware-request-x-current-path")).toBe(
    "/dashboard"
  )
  expect(response.headers.get("x-middleware-request-cookie")).toBe(
    "anha-admin.session=token"
  )
})

it("excludes the public manifest from auth redirects", () => {
  expect(config.matcher[0]).toContain("manifest.webmanifest")
})
