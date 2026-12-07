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
      name.startsWith("anha-seller.") ? { value: "revoked" } : undefined,
  }),
}))
import { GET, POST } from "@/app/api/seller-session/refresh/route"
import { DELETE } from "@/app/api/seller-session/route"

const user = {
  id: "3",
  email: "seller@example.test",
  name: "Seller",
  role: "NguoiBan",
}
function request(
  method: "GET" | "POST",
  url = "http://localhost:3001/api/seller-session/refresh?next=%2Fen%2Forders"
) {
  return new NextRequest(url, {
    method,
    headers: {
      host: "localhost:3001",
      origin: "http://localhost:3001",
      "sec-fetch-mode": method === "GET" ? "navigate" : "cors",
      cookie: "anha-seller.session=expired; anha-seller.refresh=refresh-old",
    },
  })
}
afterEach(() => vi.unstubAllGlobals())

it("refreshes a seller session and rotates both HttpOnly cookies", async () => {
  const fetchMock = vi.fn().mockResolvedValue(
    Response.json({
      user,
      accessToken: "access-new",
      refreshToken: "refresh-new",
    })
  )
  vi.stubGlobal("fetch", fetchMock)
  const response = await POST(request("POST"))
  expect(response.status).toBe(204)
  expect(response.cookies.get("anha-seller.session")?.value).toBe("access-new")
  expect(response.cookies.get("anha-seller.refresh")?.value).toBe("refresh-new")
  expect(response.headers.get("set-cookie")).toContain("HttpOnly")
  expect(JSON.parse(fetchMock.mock.calls[0]?.[1].body)).toEqual({
    refreshToken: "refresh-old",
  })
})

it("does not issue seller cookies to buyer or staff accounts", async () => {
  for (const role of ["NguoiMua", "NhanVien"]) {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          user: { ...user, role },
          accessToken: "new",
          refreshToken: "next",
        })
      )
    )
    const response = await POST(request("POST"))
    expect(response.status).toBe(403)
    expect(response.headers.get("set-cookie")).toBeNull()
  }
})

it("rejects cross-origin refresh attempts", async () => {
  const response = await POST(
    new NextRequest("http://localhost:3001/api/seller-session/refresh", {
      method: "POST",
      headers: { host: "localhost:3001", origin: "https://evil.example" },
    })
  )
  expect(response.status).toBe(403)
})

it("reports an unreachable auth backend as unavailable", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")))
  const response = await POST(request("POST"))
  expect(response.status).toBe(502)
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
      "http://localhost:3001/api/seller-session/refresh?next=https%3A%2F%2Fevil.example"
    )
  )
  expect(response.headers.get("location")).toBe("/?__session_refreshed=1")
  expect(response.cookies.get("anha-seller.session")?.value).toBe("new")
})

it("returns to the requested page when the access token is still valid", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(user)))
  const response = await GET(request("GET"))
  expect(response.headers.get("location")).toBe(
    "/en/orders?__session_refreshed=1"
  )
})

it("sends the browser to the seller login page when refresh is rejected", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(null, { status: 401 }))
  )
  const response = await GET(request("GET"))
  expect(response.headers.get("location")).toBe("/vi/login")
})

it("clears revoked seller cookies so the next visit does not loop back", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(null, { status: 401 }))
  )
  const response = await GET(request("GET"))
  const cleared = response.headers.get("set-cookie") ?? ""
  expect(cleared).toContain("anha-seller.session=;")
  expect(cleared).toContain("anha-seller.refresh=;")
})

it("still signs out locally when the API already revoked the session", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(null, { status: 401 }))
  )
  const response = await DELETE(
    new Request("http://localhost:3001/api/seller-session", {
      method: "DELETE",
      headers: { host: "localhost:3001", origin: "http://localhost:3001" },
    })
  )
  expect(response.status).toBe(204)
  expect(response.headers.get("set-cookie")).toContain("anha-seller.session=;")
})

it("refuses non-navigation GET requests", async () => {
  const response = await GET(
    new NextRequest("http://localhost:3001/api/seller-session/refresh", {
      headers: { "sec-fetch-mode": "cors" },
    })
  )
  expect(response.status).toBe(403)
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
      "https://0.0.0.0:3000/api/seller-session/refresh?next=%2F.%2F%2Fevil.example"
    )
  )
  expect(refreshed.status).toBe(307)
  expect(refreshed.headers.get("location")).toBe("/?__session_refreshed=1")
  const rejected = await GET(
    request("GET", "https://0.0.0.0:3000/api/seller-session/refresh?next=%2F")
  )
  expect(rejected.headers.get("location")).toBe("/vi/login")
})
