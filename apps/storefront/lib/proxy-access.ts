// Quy tắc truy cập của proxy `/api/[...path]`: đường dẫn nào khách chưa đăng
// nhập được gọi, và đường dẫn nào cần gắn access token của phiên. Backend vẫn
// là nơi kiểm tra quyền thật; đây chỉ là cổng sớm để proxy không thành relay mở.

/** POST công khai: đăng ký, khôi phục và đặt lại mật khẩu người mua. */
const PUBLIC_POSTS = new Set([
  "v1/auth/register",
  "v1/auth/password-recovery",
  "v1/auth/password-reset",
])

/** Nhóm GET công khai: trang chủ, danh mục, sản phẩm, tìm kiếm, trang shop, địa chính, livestream, video ngắn. */
const PUBLIC_READ_SCOPES = new Set([
  "homepage",
  "categories",
  "products",
  "search",
  "stores",
  "locations",
  "livestreams",
  "short-videos",
])

/**
 * Nhóm cần access token của phiên người mua. Kênh người bán (`v1/seller/*`) đã
 * tách sang apps/seller với cookie phiên riêng.
 */
const ACCOUNT_SCOPES = new Set([
  "cart",
  "checkout",
  "orders",
  "me",
  "notifications",
  "wallet",
  "conversations",
  "support",
  "reports",
  "complaints",
  "uploads",
  // Gửi bình luận livestream cần phiên người mua; GET livestream không có guard nên
  // token hết hạn cũng không làm trang xem lỗi.
  "livestreams",
])

export function isPublicPath(segments: string[], method: string): boolean {
  if (segments[0] !== "v1") return false
  const path = segments.join("/")
  if (method === "POST") return PUBLIC_POSTS.has(path)
  if (method === "GET" || method === "HEAD") {
    return PUBLIC_READ_SCOPES.has(segments[1] ?? "")
  }
  return false
}

/**
 * Chỉ gắn access token cho nhóm tài khoản. GET công khai đi như khách để token
 * hết hạn không làm endpoint xác thực tùy chọn (vd. gợi ý sản phẩm) trả 401.
 */
export function forwardsAccessToken(segments: string[]): boolean {
  return segments[0] === "v1" && ACCOUNT_SCOPES.has(segments[1] ?? "")
}
