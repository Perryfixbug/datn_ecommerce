import type { NextRequest } from "next/server"

// Tên cookie phiên người bán do `/api/seller-session` đặt (xem
// `lib/anha-session.ts`). Giữ ở đây để middleware không import `server-only`.
const SELLER_SESSION_COOKIE = "anha-seller.session"

// Trình duyệt có thể gắn tiền tố `__Secure-`/`__Host-` khi chạy HTTPS.
const COOKIE_NAME_PREFIXES = ["__Secure-", "__Host-"]

function stripCookiePrefix(name: string): string {
  for (const prefix of COOKIE_NAME_PREFIXES) {
    if (name.startsWith(prefix)) return name.slice(prefix.length)
  }
  return name
}

// Chỉ kiểm tra sự có mặt, không kiểm tra hiệu lực — cổng sớm ở edge không cần
// gọi backend. Backend là nơi xác thực thật; cookie giả qua được đây nhưng bị
// từ chối ở upstream. Cookie người mua (`anha-shop.*`) không mở được kênh này.
export function hasSessionCookie(request: NextRequest): boolean {
  return request.cookies
    .getAll()
    .some((cookie) => stripCookiePrefix(cookie.name) === SELLER_SESSION_COOKIE)
}

// Bỏ qua đăng nhập chỉ để xem giao diện khi phát triển; chặn cứng ở production
// để PREVIEW_AUTH=1 lỡ tay không vô hiệu hóa cổng.
export function isPreviewAuth(): boolean {
  return (
    process.env.PREVIEW_AUTH === "1" && process.env.NODE_ENV !== "production"
  )
}
