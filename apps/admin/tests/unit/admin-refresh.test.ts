// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/env", () => ({
  env: { BACKEND_URL: "http://localhost:4000", NODE_ENV: "test" },
}))
import { GET, POST } from "@/app/api/admin-session/refresh/route"

const user = {
  id: "1",
  email: "staff@example.test",
  name: "Staff",
  role: "NhanVien",
}
function request(
  method: "GET" | "POST",
  url = "http://localhost:3002/api/admin-session/refresh?next=%2Fen%2Fdashboard"
) {
  return new NextRequest(url, {
    method,
    headers: {
      host: "localhost:3002",
      origin: "http://localhost:3002",
      "sec-fetch-mode": method === "GET" ? "navigate" : "cors",
      cookie: "anha-admin.session=expired; anha-admin.refresh=refresh-old",
    },
  })
}
afterEach(() => vi.unstubAllGlobals())

it("rotates staff tokens into HttpOnly cookies without exposing them in the body", async () => {
  const upstream = vi.fn().mockResolvedValue(
    Response.json({
      accessToken: "access-new",
      refreshToken: "refresh-new",
      user,
    })
  )
  vi.stubGlobal("fetch", upstream)
  const response = await POST(request("POST"))
  expect(response.status).toBe(204)
  expect(response.cookies.get("anha-admin.session")?.value).toBe("access-new")
  expect(response.cookies.get("anha-admin.refresh")?.value).toBe("refresh-new")
  expect(response.headers.get("set-cookie")).toContain("HttpOnly")
  expect(upstream).toHaveBeenCalledWith(
    new URL("http://localhost:4000/api/v1/auth/refresh"),
    expect.objectContaining({
      body: JSON.stringify({ refreshToken: "refresh-old" }),
    })
  )
})

it("does not wipe newer cookies when a concurrent refresh loses rotation", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(null, { status: 401 }))
  )
  const response = await POST(request("POST"))
  expect(response.status).toBe(401)
  expect(response.headers.get("set-cookie")).toBeNull()
})

it("keeps cookies on upstream outage", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(null, { status: 503 }))
  )
  const response = await POST(request("POST"))
  expect(response.status).toBe(503)
  expect(response.headers.get("set-cookie")).toBeNull()
})

it("GET navigation refreshes and redirects to a local path only", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(
        Response.json({ accessToken: "new", refreshToken: "next", user })
      )
  )
  const response = await GET(request("GET"))
  expect(response.status).toBe(307)
  expect(response.headers.get("location")).toBe(
    "/en/dashboard?__session_refreshed=1"
  )
  expect(response.cookies.get("anha-admin.session")?.value).toBe("new")
})

it("rejects cross-origin POST before contacting backend", async () => {
  const upstream = vi.fn()
  vi.stubGlobal("fetch", upstream)
  const req = request("POST")
  req.headers.set("origin", "https://other.example")
  expect((await POST(req)).status).toBe(403)
  expect(upstream).not.toHaveBeenCalled()
})

it("GET clears revoked cookies before sending the browser to login", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(null, { status: 401 }))
  )
  const response = await GET(request("GET"))
  expect(response.headers.get("location")).toBe("/vi/login")
  const cleared = response.headers.get("set-cookie") ?? ""
  expect(cleared).toContain("anha-admin.session=;")
  expect(cleared).toContain("anha-admin.refresh=;")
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
      "https://0.0.0.0:3000/api/admin-session/refresh?next=%2F.%2F%2Fevil.example"
    )
  )
  expect(refreshed.status).toBe(307)
  expect(refreshed.headers.get("location")).toBe("/?__session_refreshed=1")
  const rejected = await GET(
    request("GET", "https://0.0.0.0:3000/api/admin-session/refresh?next=%2F")
  )
  expect(rejected.headers.get("location")).toBe("/vi/login")
})
