import "server-only"
import { cookies, headers } from "next/headers"
import { redirect as nextRedirect } from "next/navigation"
import { anhaRefreshCookie } from "@/lib/anha-session"
import { SessionExpiredError } from "@/lib/session-expired"

export async function withSessionRefresh<T>(lookup: () => Promise<T>) {
  try {
    return await lookup()
  } catch (error) {
    if (!(error instanceof SessionExpiredError)) throw error
    const current = await headers()
    if (
      !(await cookies()).has(anhaRefreshCookie) ||
      current.get("x-admin-refresh-attempt") === "1"
    )
      return null
    const path = current.get("x-current-path")
    const next =
      path && path.startsWith("/") && !path.startsWith("//")
        ? path
        : "/dashboard"
    nextRedirect("/api/admin-session/refresh?next=" + encodeURIComponent(next))
  }
}
