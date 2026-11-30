import { beforeEach, describe, expect, it, vi } from "vitest"

import { loadByPublicRef } from "@/lib/public-ref"

const { notFound, permanentRedirect } = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND")
  }),
  permanentRedirect: vi.fn((args: unknown) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { args })
  }),
}))

vi.mock("server-only", () => ({}))
vi.mock("next/navigation", () => ({ notFound }))
vi.mock("@/i18n/navigation", () => ({ permanentRedirect }))

const product = { productId: "42", name: "Ghế Đôn", code: "SP42" }

function load(ref: string, query?: Record<string, string>) {
  const byId = vi.fn(async () => product)
  const byCode = vi.fn(async () => product)
  const result = loadByPublicRef({
    ref,
    locale: "vi",
    pathOf: (item) => `/products/${item.code}`,
    query,
    byId,
    byCode,
  })
  return { result, byId, byCode }
}

describe("loadByPublicRef", () => {
  beforeEach(() => {
    notFound.mockClear()
    permanentRedirect.mockClear()
  })

  it("tra theo mã và trả dữ liệu khi slug đã chuẩn", async () => {
    const { result, byCode, byId } = load("ghe-don-SP42")
    await expect(result).resolves.toEqual({ status: "ready", data: product })
    expect(byCode).toHaveBeenCalledWith("SP42", expect.anything())
    expect(byId).not.toHaveBeenCalled()
  })

  it("chuyển hướng vĩnh viễn id kiểu cũ và slug lệch tên về URL chuẩn", async () => {
    const legacy = load("42")
    await expect(legacy.result).rejects.toThrow("NEXT_REDIRECT")
    expect(legacy.byId).toHaveBeenCalledWith("42", expect.anything())
    expect(permanentRedirect).toHaveBeenLastCalledWith({
      href: { pathname: "/products/SP42", query: undefined },
      locale: "vi",
    })

    const stale = load("ten-cu-sp42", { sort: "priceAsc" })
    await expect(stale.result).rejects.toThrow("NEXT_REDIRECT")
    expect(permanentRedirect).toHaveBeenLastCalledWith({
      href: { pathname: "/products/SP42", query: { sort: "priceAsc" } },
      locale: "vi",
    })
  })

  it("trả 404 khi tham số không phải mã hợp lệ", async () => {
    await expect(load("ghe-don-").result).rejects.toThrow("NEXT_NOT_FOUND")
    expect(notFound).toHaveBeenCalled()
  })

  it("giữ trạng thái lỗi của API, không chuyển hướng", async () => {
    const result = await loadByPublicRef({
      ref: "ghe-SP1",
      locale: "vi",
      pathOf: () => "/x",
      byId: vi.fn(),
      byCode: vi.fn(async () => {
        throw { isAxiosError: true, response: { status: 404 } }
      }),
    })
    expect(result.status).not.toBe("ready")
    expect(permanentRedirect).not.toHaveBeenCalled()
  })
})
