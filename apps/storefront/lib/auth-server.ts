import "server-only"

import { cache } from "react"

import { env } from "@/lib/env"
import { logger } from "@/lib/logger"
import { isPreviewAuth } from "@/lib/session-cookie"
import { getAnhaAccessToken } from "@/lib/anha-session"
import { SessionExpiredError } from "@/lib/session-expired"

interface Session {
  user: {
    id: string
    email: string
    role?: string
    name?: string
    image?: string | null
  }
  session: {
    id: string
    expiresAt: string
  }
}

/**
 * Design-preview session used only when PREVIEW_AUTH=1. Lets you browse the
 * authenticated app/admin surfaces without a running backend. Off by default.
 */
const PREVIEW_SESSION: Session = {
  user: {
    id: "preview-user",
    email: "preview@turbo.local",
    name: "Preview User",
    role: "NguoiMua",
  },
  session: {
    id: "preview-session",
    expiresAt: "2099-01-01T00:00:00.000Z",
  },
}

/**
 * Server-side session lookup. Skips the public proxy and talks to the backend
 * directly — we're already on the server, so no extra hop needed.
 *
 * Wrapped in React.cache() so multiple RSCs in the same request share a single
 * backend round-trip instead of each re-fetching the session.
 *
 * Returns null on any failure so the caller redirects to sign-in, but a failure
 * that is not a plain 401 is logged — a broken auth backend must not look
 * identical to a signed-out visitor in the logs.
 */
export const getServerSession = cache(async (): Promise<Session | null> => {
  if (isPreviewAuth()) return PREVIEW_SESSION

  // Đọc cookie ngoài try: lỗi "dynamic server usage" của Next phải được ném ra
  // để route chuyển sang render động thay vì bị ghi log như lỗi xác thực.
  const accessToken = await getAnhaAccessToken()
  if (!accessToken) return null

  try {
    const response = await fetch(new URL("/api/v1/auth/me", env.BACKEND_URL), {
      headers: { Authorization: "Bearer " + accessToken },
      cache: "no-store",
    })
    if (response.status === 401) throw new SessionExpiredError()
    if (!response.ok) throw new Error("Không thể xác minh phiên Shop")
    const user = await response.json()
    // Storefront chỉ nhận phiên người mua; người bán dùng apps/seller.
    if (user.role !== "NguoiMua") return null
    return { user, session: { id: user.id, expiresAt: "" } }
  } catch (error) {
    if (error instanceof SessionExpiredError) throw error
    logger.error({ err: error }, "session lookup failed")
    throw error
  }
})
