import "server-only"

import { cache } from "react"

import { env } from "@/lib/env"
import { logger } from "@/lib/logger"
import { isPreviewAuth } from "@/lib/session-cookie"
import { getSellerAccessToken } from "@/lib/anha-session"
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
 * Phiên giả chỉ dùng khi PREVIEW_AUTH=1 để xem giao diện kênh người bán mà
 * không cần backend. Mặc định tắt.
 */
const PREVIEW_SESSION: Session = {
  user: {
    id: "preview-user",
    email: "preview@turbo.local",
    name: "Preview Seller",
    role: "NguoiBan",
  },
  session: {
    id: "preview-session",
    expiresAt: "2099-01-01T00:00:00.000Z",
  },
}

/**
 * Tra phiên người bán phía server bằng access token trong cookie
 * `anha-seller.session`, gọi thẳng backend (`/api/v1/auth/me`) thay vì đi qua
 * proxy công khai.
 *
 * Bọc `React.cache()` để các RSC trong cùng request dùng chung một lượt gọi.
 * Không có cookie thì trả null để nơi gọi chuyển về đăng nhập. Access token bị
 * từ chối (401) ném `SessionExpiredError` để `withSessionRefresh` làm mới phiên;
 * lỗi khác được ghi log rồi ném tiếp — backend xác thực hỏng không được trông
 * như người bán chưa đăng nhập.
 */
export const getServerSession = cache(async (): Promise<Session | null> => {
  if (isPreviewAuth()) return PREVIEW_SESSION

  // Đọc cookie ngoài try: lỗi "dynamic server usage" của Next phải được ném ra
  // để route chuyển sang render động thay vì bị ghi log như lỗi xác thực.
  const accessToken = await getSellerAccessToken()
  if (!accessToken) return null

  try {
    const response = await fetch(new URL("/api/v1/auth/me", env.BACKEND_URL), {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    })
    if (response.status === 401) throw new SessionExpiredError()
    if (!response.ok) throw new Error("Không thể xác minh phiên người bán")
    // Không lọc vai trò ở đây: layout kênh hiển thị thông báo thiếu quyền cho
    // tài khoản không phải NguoiBan.
    const user = (await response.json()) as Session["user"]
    return { user, session: { id: user.id, expiresAt: "" } }
  } catch (error) {
    if (error instanceof SessionExpiredError) throw error
    logger.error({ err: error }, "session lookup failed")
    throw error
  }
})
