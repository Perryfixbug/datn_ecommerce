// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/env", () => ({
  env: { BACKEND_URL: "http://localhost:4000", NODE_ENV: "test" },
}))
import { POST } from "@/app/api/admin-session/route"

afterEach(() => vi.unstubAllGlobals())

const user = {
  id: "1",
  email: "staff@example.com",
  name: "Staff",
  role: "NhanVien",
}
const credentials = { email: user.email, password: "password123" }
function loginRequest(origin = "http://localhost:3002") {
  return new Request("http://localhost:3002/api/admin-session", {
    method: "POST",
    headers: {
      origin,
      host: "localhost:3002",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(credentials),
  })
}

it("forwards credentials and returns only user data with HttpOnly token cookies", async () => {
  const fetch = vi.fn().mockResolvedValue(
    Response.json({
      user,
      accessToken: "access-test",
      refreshToken: "refresh-test",
    })
  )
  vi.stubGlobal("fetch", fetch)
  const response = await POST(loginRequest())
  expect(fetch).toHaveBeenCalledWith(
    new URL("http://localhost:4000/api/v1/auth/login"),
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify(credentials),
      cache: "no-store",
    })
  )
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ user })
  expect(response.cookies.get("anha-admin.session")?.value).toBe("access-test")
  expect(response.cookies.get("anha-admin.refresh")?.value).toBe("refresh-test")
  expect(response.headers.get("set-cookie")).toContain("HttpOnly")
  expect(response.headers.get("set-cookie")).toContain("SameSite=lax")
})

it.each(["NguoiMua", "NguoiBan"])(
  "rejects role %s without setting cookies",
  async (role) => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          user: { ...user, role },
          accessToken: "access-test",
          refreshToken: "refresh-test",
        })
      )
    )
    const response = await POST(loginRequest())
    expect(response.status).toBe(403)
    expect(response.headers.get("set-cookie")).toBeNull()
  }
)

it("preserves invalid credential status without setting cookies", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(null, { status: 401 }))
  )
  const response = await POST(loginRequest())
  expect(response.status).toBe(401)
  expect(response.headers.get("set-cookie")).toBeNull()
})

it("rejects cross-origin login before contacting backend", async () => {
  const fetch = vi.fn()
  vi.stubGlobal("fetch", fetch)
  expect((await POST(loginRequest("https://other.example"))).status).toBe(403)
  expect(fetch).not.toHaveBeenCalled()
})

it("handles unavailable backend without creating cookies", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")))
  const response = await POST(loginRequest())
  expect(response.status).toBe(502)
  expect(response.headers.get("set-cookie")).toBeNull()
})

it("rejects malformed backend session without creating cookies", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json({ user: { role: "NhanVien" } }))
  )
  const response = await POST(
    new Request("http://localhost:3002/api/admin-session", {
      method: "POST",
      headers: { origin: "http://localhost:3002", host: "localhost:3002" },
      body: JSON.stringify({
        email: "staff@example.com",
        password: "password123",
      }),
    })
  )
  expect(response.status).toBe(502)
  expect(response.headers.get("set-cookie")).toBeNull()
})
