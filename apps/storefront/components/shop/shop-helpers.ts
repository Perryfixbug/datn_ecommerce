// Helper thuần dùng chung cho vỏ cửa hàng, trang chủ và chi tiết sản phẩm.

const vnd = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
})

/** Định dạng giá dạng chuỗi số nguyên (đơn vị đồng) sang tiền Việt. */
export function formatVnd(amount: string | bigint) {
  if (typeof amount === "bigint") return vnd.format(amount)
  return /^\d+$/.test(amount) ? vnd.format(BigInt(amount)) : amount
}

/** Giá một mức hoặc khoảng giá "thấp – cao" khi biến thể có giá khác nhau. */
export function formatPriceRange(min: string, max: string) {
  return min === max || !/^\d+$/.test(max) || BigInt(max) <= BigInt(min)
    ? formatVnd(min)
    : `${formatVnd(min)} – ${formatVnd(max)}`
}

/** Chỉ nhận ảnh http(s) để tránh chèn URL lạ vào thuộc tính style. */
export function isRemoteImage(url: string | null | undefined): url is string {
  return typeof url === "string" && /^https?:\/\//i.test(url)
}

/** Giá trị CSS `background-image` an toàn cho URL ảnh từ API. */
export function backgroundImage(url: string) {
  return `url(${JSON.stringify(url)})`
}

/**
 * Đích của form tìm kiếm: trang `/search`; locale mặc định không có tiền tố
 * đường dẫn (next-intl `localePrefix: "as-needed"`).
 */
export function searchActionFor(locale: string, defaultLocale = "vi") {
  return locale === defaultLocale ? "/search" : `/${locale}/search`
}

/** Giới hạn số lượng mua trong khoảng [1, tồn kho]; hết hàng vẫn giữ 1. */
export function clampQuantity(value: number, stock: number) {
  if (!Number.isFinite(value)) return 1
  const max = Math.max(1, Math.floor(stock))
  return Math.min(max, Math.max(1, Math.floor(value)))
}

/** Chỉ số ảnh kế tiếp/trước đó trong thư viện ảnh, quay vòng hai đầu. */
export function cycleIndex(current: number, step: number, length: number) {
  if (length <= 0) return 0
  return (((current + step) % length) + length) % length
}

/** Chuẩn hóa từ khóa tìm kiếm từ query string. */
export function normalizeSearch(value: string | string[] | undefined) {
  return typeof value === "string" ? value.trim().slice(0, 100) : ""
}

/** Lấy mã HTTP từ lỗi axios của client sinh tự động, nếu có. */
export function apiErrorStatus(error: unknown) {
  if (typeof error !== "object" || error === null) return undefined
  const response = (error as { response?: { status?: unknown } }).response
  return typeof response?.status === "number" ? response.status : undefined
}

export type LoadFailure = "unavailable" | "unauthorized" | "error"

/**
 * Phân loại lỗi tải dữ liệu: 404 nghĩa là API nghiệp vụ chưa mở hoặc tài
 * nguyên không công khai; 401 cần đăng nhập; còn lại là lỗi chung.
 */
export function loadFailureOf(error: unknown): LoadFailure {
  const status = apiErrorStatus(error)
  if (status === 404) return "unavailable"
  if (status === 401) return "unauthorized"
  return "error"
}

/** Điểm đánh giá một chữ số thập phân; null khi chưa có đánh giá. */
export function formatRating(value: number | null | undefined) {
  return value == null ? null : (Math.round(value * 10) / 10).toFixed(1)
}

/** Tỷ lệ phản hồi (0–100) làm tròn; null khi chưa đủ dữ liệu (R-02). */
export function formatResponseRate(value: number | null | undefined) {
  return value == null ? null : `${Math.round(value)}%`
}

/**
 * Đường dẫn nội bộ an toàn cho banner/quảng cáo trang chủ: chỉ nhận đường dẫn
 * tuyệt đối trong site, loại `//host` và `/\host`.
 */
export function safeInternalPath(value: string | null | undefined) {
  if (typeof value !== "string" || !value.startsWith("/")) return null
  if (value.startsWith("//") || value.startsWith("/\\")) return null
  return value
}

type WholesaleTier = {
  minQuantity: number
  maxQuantity?: number
  unitPrice: string
}

/**
 * Đơn giá áp dụng theo bậc giá sỉ khớp số lượng; không khớp bậc nào thì dùng
 * giá lẻ. Dùng để hiển thị tức thì trong lúc chờ báo giá từ máy chủ.
 */
export function wholesaleUnitPrice(
  retail: string,
  tiers: readonly WholesaleTier[],
  quantity: number
) {
  const tier = tiers.find(
    (item) =>
      quantity >= item.minQuantity &&
      (item.maxQuantity == null || quantity <= item.maxQuantity)
  )
  return tier?.unitPrice ?? retail
}

/** Tham số `buyNow` của trang đặt hàng: `<productId>:<variantId>:<quantity>`. */
export function buyNowParam(
  productId: string,
  variantId: string,
  quantity: number
) {
  return `${productId}:${variantId}:${quantity}`
}
