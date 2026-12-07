// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/env", () => ({
  env: { BACKEND_URL: "http://localhost:4000", NODE_ENV: "test" },
}))
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name.startsWith("anha-shop.") ? { value: "revoked" } : undefined,
  }),
}))
import { GET, POST } from "@/app/api/shop-session/refresh/route"
import { DELETE } from "@/app/api/shop-session/route"

const user = {
  id: "2",
  email: "buyer@example.test",
  name: "Buyer",
  role: "NguoiMua",
}
function request(
  method: "GET" | "POST",
  url = "http://localhost:3000/api/shop-session/refresh?next=%2Fen%2Forders"
) {
  return new NextRequest(url, {
    method,
    headers: {
      host: "localhost:3000",
      origin: "http://localhost:3000",
      "sec-fetch-mode": method === "GET" ? "navigate" : "cors",
      cookie: "anha-shop.session=expired; anha-shop.refresh=refresh-old",
    },
  })
}
afterEach(() => vi.unstubAllGlobals())

it("refreshes a buyer session and rotates both HttpOnly cookies", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      Response.json({
        user,
        accessToken: "access-new",
        refreshToken: "refresh-new",
      })
    )
  )
  const response = await POST(request("POST"))
  expect(response.status).toBe(204)
  expect(response.cookies.get("anha-shop.session")?.value).toBe("access-new")
  expect(response.cookies.get("anha-shop.refresh")?.value).toBe("refresh-new")
  expect(response.headers.get("set-cookie")).toContain("HttpOnly")
})

it("does not issue shop cookies to staff accounts", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      Response.json({
        user: { ...user, role: "NhanVien" },
        accessToken: "new",
        refreshToken: "next",
      })
    )
  )
  const response = await POST(request("POST"))
  expect(response.status).toBe(403)
  expect(response.headers.get("set-cookie")).toBeNull()
})

it("rejects external return URLs after GET refresh", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(
        Response.json({ user, accessToken: "new", refreshToken: "next" })
      )
  )
  const response = await GET(
    request(
      "GET",
      "http://localhost:3000/api/shop-session/refresh?next=https%3A%2F%2Fevil.example"
    )
  )
  expect(response.headers.get("location")).toBe("/?__session_refreshed=1")
})

it("does not refresh seller sessions on the buyer storefront", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      Response.json({
        user: { ...user, role: "NguoiBan" },
        accessToken: "new",
        refreshToken: "next",
      })
    )
  )
  const response = await POST(request("POST"))
  expect(response.status).toBe(403)
  expect(response.headers.get("set-cookie")).toBeNull()
})

it("sends the browser to the default-locale login when refresh is rejected", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(null, { status: 401 }))
  )
  const response = await GET(request("GET"))
  expect(response.headers.get("location")).toBe("/vi/login")
})

it("clears revoked session cookies so the login page does not loop back", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(null, { status: 401 }))
  )
  const response = await GET(request("GET"))
  const cleared = response.headers.get("set-cookie") ?? ""
  expect(cleared).toContain("anha-shop.session=;")
  expect(cleared).toContain("anha-shop.refresh=;")
})

it("still signs out locally when the API already revoked the session", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(null, { status: 401 }))
  )
  const response = await DELETE(
    new Request("http://localhost:3000/api/shop-session", {
      method: "DELETE",
      headers: { host: "localhost:3000", origin: "http://localhost:3000" },
    })
  )
  expect(response.status).toBe(204)
  expect(response.headers.get("set-cookie")).toContain("anha-shop.session=;")
})

// Hồi quy: sau tunnel, URL request của route handler là địa chỉ bind nội bộ;
// Location phải là đường dẫn tương đối để không đưa trình duyệt tới 0.0.0.0.
it("redirects with relative paths even when bound to an internal address", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(
        Response.json({ user, accessToken: "new", refreshToken: "next" })
      )
      .mockResolvedValue(new Response(null, { status: 401 }))
  )
  const refreshed = await GET(
    request(
      "GET",
      "https://0.0.0.0:3000/api/shop-session/refresh?next=%2F.%2F%2Fevil.example"
    )
  )
  expect(refreshed.status).toBe(307)
  expect(refreshed.headers.get("location")).toBe("/?__session_refreshed=1")
  const rejected = await GET(
    request("GET", "https://0.0.0.0:3000/api/shop-session/refresh?next=%2F")
  )
  expect(rejected.headers.get("location")).toBe("/vi/login")
})
