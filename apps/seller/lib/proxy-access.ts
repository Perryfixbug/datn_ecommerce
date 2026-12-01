// Quy tắc truy cập của proxy `/api/[...path]` trong kênh người bán: đường dẫn
// nào khách chưa đăng nhập được gọi, và đường dẫn nào cần gắn access token của
// phiên người bán. Backend vẫn là nơi kiểm tra quyền thật; đây chỉ là cổng sớm
// để proxy không thành relay mở.

/** POST công khai: đăng ký, khôi phục và đặt lại mật khẩu người bán. */
const PUBLIC_POSTS = new Set([
  "v1/seller/auth/register",
  "v1/seller/auth/password-recovery",
  "v1/seller/auth/password-reset",
])

/**
 * Nhóm cần access token của phiên người bán: kênh người bán (`v1/seller/*`) và
 * xin chữ ký tải ảnh/video (`v1/uploads/*`).
 */
const ACCOUNT_SCOPES = new Set(["seller", "uploads"])

export function isPublicPath(segments: string[], method: string): boolean {
  if (segments[0] !== "v1") return false
  if (method === "POST") return PUBLIC_POSTS.has(segments.join("/"))
  return false
}

/** Chỉ gắn access token cho các endpoint thuộc `ACCOUNT_SCOPES`. */
export function forwardsAccessToken(segments: string[]): boolean {
  return segments[0] === "v1" && ACCOUNT_SCOPES.has(segments[1] ?? "")
}
