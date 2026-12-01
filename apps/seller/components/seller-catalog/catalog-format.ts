import type {
  ProductsListParams,
  SellerProductsProductSummary,
  SellerProductsProductSummaryModerationStatus,
  SellerProductsProductSummaryStatus,
  SellerProductsVariant,
} from "./catalog-types"

// Helper thuần dùng chung cho các màn hình sản phẩm và danh mục cửa hàng của
// người bán: đọc `?store=`, nhãn/màu trạng thái, định dạng giá và lỗi API.

const ID_PATTERN = /^[1-9][0-9]{0,18}$/

/** Mã cửa hàng/sản phẩm hợp lệ theo hợp đồng (số nguyên dương dạng chuỗi). */
export function parseId(value: unknown): string | null {
  const raw = Array.isArray(value) ? value[0] : value
  return typeof raw === "string" && ID_PATTERN.test(raw) ? raw : null
}

/** Ngưỡng tồn kho được coi là "sắp hết hàng" trên bảng sản phẩm. */
const LOW_STOCK_THRESHOLD = 5

export type StockLevel = "out" | "low" | "ok"

export function stockLevel(stock: number): StockLevel {
  if (stock <= 0) return "out"
  if (stock <= LOW_STOCK_THRESHOLD) return "low"
  return "ok"
}

export type BadgeTone = "green" | "amber" | "red" | "gray"

export type ProductBadgeKey =
  | "selling"
  | "lowStock"
  | "outOfStock"
  | "hidden"
  | "locked"

const statusBadge: Record<
  SellerProductsProductSummaryStatus,
  { key: ProductBadgeKey; tone: BadgeTone } | null
> = {
  Hien: null,
  An: { key: "hidden", tone: "red" },
  Khoa: { key: "locked", tone: "red" },
}

/** Nhãn trạng thái bán: sản phẩm đang hiện được tách theo mức tồn kho. */
export function productBadge(
  product: Pick<SellerProductsProductSummary, "status" | "stock">
): { key: ProductBadgeKey; tone: BadgeTone } {
  const fixed = statusBadge[product.status]
  if (fixed) return fixed
  const level = stockLevel(product.stock)
  if (level === "out") return { key: "outOfStock", tone: "red" }
  if (level === "low") return { key: "lowStock", tone: "amber" }
  return { key: "selling", tone: "green" }
}

const moderationTone: Record<
  SellerProductsProductSummaryModerationStatus,
  BadgeTone | null
> = {
  // Quyết định R-08: không duyệt thủ công; chỉ hiển thị khi API trả trạng thái khác.
  DaDuyet: null,
  ChoDuyet: "amber",
  TuChoi: "red",
}

export function moderationBadge(
  status: SellerProductsProductSummaryModerationStatus
): {
  key: SellerProductsProductSummaryModerationStatus
  tone: BadgeTone
} | null {
  const tone = moderationTone[status]
  return tone ? { key: status, tone } : null
}

/** Các tab lọc trên danh sách sản phẩm và tham số API tương ứng. */
export const productTabs = [
  "all",
  "selling",
  "outOfStock",
  "hidden",
  "locked",
] as const
export type ProductTab = (typeof productTabs)[number]

export function parseProductTab(value: unknown): ProductTab {
  const raw = Array.isArray(value) ? value[0] : value
  return productTabs.find((tab) => tab === raw) ?? "all"
}

export function tabParams(
  tab: ProductTab
): Pick<ProductsListParams, "status" | "inStock"> {
  switch (tab) {
    case "selling":
      return { status: "Hien", inStock: "true" }
    case "outOfStock":
      return { inStock: "false" }
    case "hidden":
      return { status: "An" }
    case "locked":
      return { status: "Khoa" }
    case "all":
      return {}
  }
}

const numberFormat = new Intl.NumberFormat("vi-VN")

/** Định dạng số tiền VND dạng chuỗi số nguyên, ví dụ "4290000" → "4.290.000₫". */
export function formatPrice(amount: string): string {
  try {
    return `${numberFormat.format(BigInt(amount))}₫`
  } catch {
    return amount
  }
}

/** Khoảng giá của các biến thể; trả null khi chưa có biến thể. */
export function priceRange(
  variants: Pick<SellerProductsVariant, "price">[]
): { min: string; max: string } | null {
  if (!variants.length) return null
  let min = BigInt(variants[0]!.price)
  let max = min
  for (const variant of variants) {
    const price = BigInt(variant.price)
    if (price < min) min = price
    if (price > max) max = price
  }
  return { min: min.toString(), max: max.toString() }
}

export function formatPriceRange(range: { min: string; max: string }): string {
  return range.min === range.max
    ? formatPrice(range.min)
    : `${numberFormat.format(BigInt(range.min))}–${formatPrice(range.max)}`
}

export type ApiErrorInfo = {
  status: number | null
  message: string | null
  fields: Record<string, string>
}

/**
 * Đọc lỗi từ client axios (`error.response.data.error`) theo dạng
 * `CommonErrorResponse` mà không phụ thuộc trực tiếp vào axios.
 */
export function getApiError(error: unknown): ApiErrorInfo {
  const response =
    typeof error === "object" && error !== null && "response" in error
      ? (error as { response?: { status?: unknown; data?: unknown } }).response
      : undefined
  const status = typeof response?.status === "number" ? response.status : null
  const body =
    typeof response?.data === "object" && response.data !== null
      ? (response.data as { error?: unknown }).error
      : undefined
  const info: ApiErrorInfo = { status, message: null, fields: {} }
  if (typeof body !== "object" || body === null) return info
  const { message, details } = body as { message?: unknown; details?: unknown }
  if (typeof message === "string" && message.trim()) info.message = message
  if (Array.isArray(details))
    for (const detail of details) {
      if (typeof detail !== "object" || detail === null) continue
      const { field, message: text } = detail as {
        field?: unknown
        message?: unknown
      }
      if (typeof field === "string" && typeof text === "string")
        info.fields[field] = text
    }
  return info
}
