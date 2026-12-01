// @vitest-environment node
import { expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "anha-seller.session" ? { value: "expired" } : undefined,
  }),
  headers: async () => new Headers(),
}))
vi.mock("@/lib/env", () => ({ env: { BACKEND_URL: "http://localhost:4000" } }))
vi.mock("@/lib/session-cookie", () => ({ isPreviewAuth: () => false }))
import { getServerSession } from "@/lib/auth-server"

it("signals an expired access token for browser navigation refresh", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(null, { status: 401 }))
  )
  await expect(getServerSession()).rejects.toMatchObject({
    name: "SessionExpiredError",
  })
  vi.unstubAllGlobals()
})
