import "server-only"
import { cookies, headers } from "next/headers"
import { redirect as nextRedirect } from "next/navigation"
import { sellerRefreshCookie } from "@/lib/anha-session"
import { SessionExpiredError } from "@/lib/session-expired"

// Khi access token hết hạn trong lúc render, chuyển trình duyệt sang route làm
// mới phiên người bán rồi quay lại trang hiện tại. Chỉ thử một lần mỗi lượt
// điều hướng (`x-seller-refresh-attempt`) để tránh vòng lặp chuyển hướng.
export async function withSessionRefresh<T>(lookup: () => Promise<T>) {
  try {
    return await lookup()
  } catch (error) {
    if (!(error instanceof SessionExpiredError)) throw error
    const current = await headers()
    if (
      !(await cookies()).has(sellerRefreshCookie) ||
      current.get("x-seller-refresh-attempt") === "1"
    )
      return null
    const path = current.get("x-current-path")
    const next =
      path && path.startsWith("/") && !path.startsWith("//") ? path : "/"
    nextRedirect("/api/seller-session/refresh?next=" + encodeURIComponent(next))
  }
}
