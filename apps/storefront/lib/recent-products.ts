// Danh sách sản phẩm vừa xem trong phiên (công thức theo phiên của gợi ý C-013).
// Lưu ở cookie first-party để Server Component đọc được; chỉ chứa ID sản phẩm
// công khai, không chứa thông tin cá nhân.

export const recentProductsCookie = "anha-shop.recent"
export const RECENT_PRODUCTS_MAX = 20
const RECENT_MAX_AGE_SECONDS = 30 * 24 * 60 * 60
const ID = /^[0-9]{1,19}$/

/** Đọc giá trị cookie thành danh sách ID hợp lệ, mới nhất trước, không trùng. */
export function parseRecentProducts(value: string | undefined): string[] {
  if (!value) return []
  const ids: string[] = []
  for (const part of decodeURIComponent(value).split(",")) {
    if (ID.test(part) && !ids.includes(part)) ids.push(part)
    if (ids.length >= RECENT_PRODUCTS_MAX) break
  }
  return ids
}

/** Đưa sản phẩm vừa xem lên đầu danh sách và giữ tối đa RECENT_PRODUCTS_MAX. */
export function pushRecentProduct(ids: string[], productId: string) {
  if (!ID.test(productId)) return ids
  return [productId, ...ids.filter((id) => id !== productId)].slice(
    0,
    RECENT_PRODUCTS_MAX
  )
}

/**
 * Ghép ngữ cảnh gợi ý: sản phẩm ưu tiên (vd. đang trong giỏ) đứng trước, rồi tới
 * sản phẩm vừa xem; bỏ trùng, giữ tối đa RECENT_PRODUCTS_MAX. API loại mọi ID
 * ngữ cảnh khỏi kết quả nên sản phẩm đã trong giỏ không bị gợi ý lại.
 */
export function mergeContextProducts(first: string[], recent: string[]) {
  const ids: string[] = []
  for (const id of [...first, ...recent]) {
    if (ID.test(id) && !ids.includes(id)) ids.push(id)
    if (ids.length >= RECENT_PRODUCTS_MAX) break
  }
  return ids
}

/** Tham số recentProductIds cho API; undefined khi rỗng. */
export function recentProductsParam(ids: string[]) {
  return ids.length ? ids.join(",") : undefined
}

function readCookie(source: string, name: string) {
  for (const part of source.split(";")) {
    const [key, ...rest] = part.trim().split("=")
    if (key === name) return rest.join("=")
  }
  return undefined
}

/** Đọc danh sách vừa xem từ document.cookie (chỉ chạy ở trình duyệt). */
export function readRecentProducts(source = document.cookie) {
  return parseRecentProducts(readCookie(source, recentProductsCookie))
}

/** Ghi lượt xem vào cookie; SameSite=Lax, hết hạn sau 30 ngày. */
export function rememberRecentProduct(productId: string) {
  const ids = pushRecentProduct(readRecentProducts(), productId)
  const secure = window.location.protocol === "https:" ? "; Secure" : ""
  document.cookie = `${recentProductsCookie}=${encodeURIComponent(ids.join(","))}; Path=/; Max-Age=${RECENT_MAX_AGE_SECONDS}; SameSite=Lax${secure}`
}
