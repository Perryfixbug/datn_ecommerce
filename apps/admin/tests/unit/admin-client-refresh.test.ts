import { afterEach, expect, it, vi } from "vitest"

import { apiClient } from "@shared/api-client"
import { configureSessionRefresh } from "@shared/api-client"

afterEach(() => {
  vi.unstubAllGlobals()
  configureSessionRefresh(null)
})

it("coalesces simultaneous expired reads into one refresh and retries once", async () => {
  let fresh = false
  const refresh = vi.fn().mockImplementation(async () => {
    fresh = true
    return "ok" as const
  })
  configureSessionRefresh(refresh)
  const adapter = vi
    .fn()
    .mockImplementation(async (config: { url: string }) => {
      if (!fresh)
        throw { isAxiosError: true, config, response: { status: 401 } }
      return { data: { ok: true }, status: 200, config }
    })
  const [a, b] = await Promise.all([
    apiClient.get("/api/v1/admin/accounts", { adapter }),
    apiClient.get("/api/v1/admin/stores", { adapter }),
  ])
  expect(a.data).toEqual({ ok: true })
  expect(b.data).toEqual({ ok: true })
  expect(refresh).toHaveBeenCalledTimes(1)
  expect(adapter).toHaveBeenCalledTimes(4)
})

it("does not replay a POST after refreshing", async () => {
  const refresh = vi.fn().mockResolvedValue("ok")
  configureSessionRefresh(refresh)
  const adapter = vi.fn().mockRejectedValue({
    isAxiosError: true,
    config: { method: "post", url: "/api/v1/admin/stores" },
    response: { status: 401 },
  })
  await expect(
    apiClient.post("/api/v1/admin/stores", {}, { adapter })
  ).rejects.toBeTruthy()
  expect(adapter).toHaveBeenCalledTimes(1)
  expect(refresh).toHaveBeenCalledTimes(1)
})

it("does not refresh on forbidden responses", async () => {
  const refresh = vi.fn()
  configureSessionRefresh(refresh)
  const adapter = vi.fn().mockRejectedValue({
    isAxiosError: true,
    config: { method: "get", url: "/api/v1/admin/accounts" },
    response: { status: 403 },
  })
  await expect(
    apiClient.get("/api/v1/admin/accounts", { adapter })
  ).rejects.toBeTruthy()
  expect(refresh).not.toHaveBeenCalled()
})

it("redirects with the current app path when refresh is invalid", async () => {
  const redirect = vi.fn()
  configureSessionRefresh(vi.fn().mockResolvedValue("invalid"), redirect)
  window.history.replaceState({}, "", "/en/dashboard?tab=orders")
  const adapter = vi.fn().mockRejectedValue({
    isAxiosError: true,
    config: { method: "get", url: "/api/v1/admin/accounts" },
    response: { status: 401 },
  })

  await expect(
    apiClient.get("/api/v1/admin/accounts", { adapter })
  ).rejects.toBeTruthy()

  expect(redirect).toHaveBeenCalledWith("/en/dashboard?tab=orders")
})

it("does not redirect again when already on a locale login page", async () => {
  const redirect = vi.fn()
  configureSessionRefresh(vi.fn().mockResolvedValue("invalid"), redirect)
  window.history.replaceState({}, "", "/en/login")
  const adapter = vi.fn().mockRejectedValue({
    isAxiosError: true,
    config: { method: "get", url: "/api/v1/admin/accounts" },
    response: { status: 401 },
  })

  await expect(
    apiClient.get("/api/v1/admin/accounts", { adapter })
  ).rejects.toBeTruthy()

  expect(redirect).not.toHaveBeenCalled()
})
