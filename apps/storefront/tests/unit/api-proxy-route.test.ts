// @vitest-environment node
import { NextRequest } from "next/server"
import { afterEach, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/env", () => ({ env: { BACKEND_URL: "http://api.internal" } }))
vi.mock("@/lib/logger", () => ({ logger: { debug: vi.fn(), error: vi.fn() } }))

import { GET } from "@/app/api/[...path]/route"

const fetchMock = vi.fn<typeof fetch>()
vi.stubGlobal("fetch", fetchMock)

afterEach(() => fetchMock.mockReset())

function call(path: string, cookie?: string) {
  const request = new NextRequest(`http://localhost:3000/api/${path}`, {
    headers: cookie ? { cookie } : {},
  })
  return GET(request, {
    params: Promise.resolve({ path: path.split("?")[0]!.split("/") }),
  })
}

// Route có thể gọi fetch(url, init) hoặc fetch(Request); quy về Request để đọc.
function sent(index: number) {
  const [input, init] = fetchMock.mock.calls[index]!
  return new Request(input as RequestInfo, init)
}

function authOf(index: number) {
  return sent(index).headers.get("authorization")
}

it("gắn token người mua khi gọi gợi ý sản phẩm", async () => {
  fetchMock.mockResolvedValueOnce(Response.json({ items: [] }))
  const response = await call(
    "v1/products/recommendations?limit=4",
    "anha-shop.session=tok"
  )
  expect(response.status).toBe(200)
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(sent(0).url).toBe(
    "http://api.internal/api/v1/products/recommendations?limit=4"
  )
  expect(authOf(0)).toBe("Bearer tok")
})

// Token hết hạn không được biến gợi ý thành 401 (client sẽ đẩy về trang đăng nhập).
it("token hết hạn thì gọi lại gợi ý như khách", async () => {
  fetchMock
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockResolvedValueOnce(Response.json({ items: [{ productId: "1" }] }))
  const response = await call(
    "v1/products/recommendations?limit=4",
    "anha-shop.session=expired"
  )
  expect(response.status).toBe(200)
  expect(fetchMock).toHaveBeenCalledTimes(2)
  expect(authOf(1)).toBeNull()
  expect(sent(1).headers.get("cookie")).toBeNull()
})

it("không gọi lại như khách với endpoint tài khoản", async () => {
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 }))
  const response = await call("v1/cart", "anha-shop.session=expired")
  expect(response.status).toBe(401)
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

it("khách không có token thì gọi gợi ý một lần, không kèm Authorization", async () => {
  fetchMock.mockResolvedValueOnce(Response.json({ items: [] }))
  await call("v1/products/recommendations")
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(authOf(0)).toBeNull()
})
