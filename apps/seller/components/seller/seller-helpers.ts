import type { SellerStoresListQueryResult } from "@shared/api-client/shop"

export type SellerAccountStoreSummary =
  SellerStoresListQueryResult["items"][number]
export type SellerAccountStoreSummaryStatus =
  SellerAccountStoreSummary["status"]
export type SellerAccountStoreSummaryVerificationStatus =
  SellerAccountStoreSummary["verificationStatus"]

// ID cửa hàng truyền qua HTTP là chuỗi thập phân dương (khớp regex backend).
const STORE_ID_PATTERN = /^[1-9][0-9]{0,18}$/

export type SellerTone = "green" | "amber" | "red" | "neutral"

/** Trả về ID cửa hàng hợp lệ từ query `?store=` hoặc undefined. */
export function parseStoreId(value: string | null | undefined) {
  return typeof value === "string" && STORE_ID_PATTERN.test(value)
    ? value
    : undefined
}

/** Tạo href giữ nguyên cửa hàng đang chọn khi điều hướng trong kênh người bán. */
export function sellerHref(pathname: string, storeId?: string) {
  return storeId ? { pathname, query: { store: storeId } } : { pathname }
}

/** Cửa hàng đang quản lý: theo `?store=` nếu thuộc danh sách, nếu không lấy cửa hàng đầu tiên. */
export function resolveCurrentStore<
  T extends Pick<SellerAccountStoreSummary, "storeId">,
>(items: readonly T[], storeId?: string) {
  return items.find((item) => item.storeId === storeId) ?? items[0]
}

// Record buộc khai báo đủ mọi giá trị enum; enum mới sau codegen sẽ báo lỗi kiểu.
const storeStatusTones: Record<SellerAccountStoreSummaryStatus, SellerTone> = {
  HoatDong: "green",
  TamDong: "amber",
  BiKhoa: "red",
}

const verificationTones: Record<
  SellerAccountStoreSummaryVerificationStatus,
  SellerTone
> = {
  ChuaNop: "neutral",
  ChoDuyet: "amber",
  DaXacMinh: "green",
  TuChoi: "red",
}

export function storeStatusTone(status: SellerAccountStoreSummaryStatus) {
  return storeStatusTones[status]
}

export function verificationTone(
  status: SellerAccountStoreSummaryVerificationStatus
) {
  return verificationTones[status]
}

/**
 * Giới hạn số cửa hàng của một người bán (tính mọi trạng thái), khớp quy tắc
 * backend trả 409 STORE_LIMIT_REACHED; frontend chỉ dùng để khóa nút sớm.
 */
export const MAX_STORES_PER_SELLER = 3

/** Đã đủ số cửa hàng tối đa thì không mở form tạo mới. */
export function storeLimitReached(total: number) {
  return total >= MAX_STORES_PER_SELLER
}

/** Chỉ cửa hàng chưa nộp hoặc bị từ chối mới được gửi (lại) hồ sơ xét duyệt. */
export function canSubmitVerification(
  status: SellerAccountStoreSummaryVerificationStatus
) {
  return status === "ChuaNop" || status === "TuChoi"
}

export type StoreStatusAction = "pause" | "resume" | "locked" | "unverified"

/**
 * S-009 (R-07): người bán tự tạm đóng/mở lại gian hàng đã duyệt. Gian hàng BiKhoa chỉ
 * Admin gỡ khóa nên người bán không có thao tác.
 */
export function storeStatusAction(
  status: SellerAccountStoreSummaryStatus,
  verificationStatus: SellerAccountStoreSummaryVerificationStatus
): StoreStatusAction {
  if (status === "BiKhoa") return "locked"
  if (verificationStatus !== "DaXacMinh") return "unverified"
  return status === "TamDong" ? "resume" : "pause"
}

export type StoreFilter = "all" | SellerAccountStoreSummaryStatus

export function filterStores<T extends SellerAccountStoreSummary>(
  items: readonly T[],
  filter: StoreFilter,
  search: string
) {
  const keyword = search.trim().toLocaleLowerCase("vi")
  return items.filter(
    (item) =>
      (filter === "all" || item.status === filter) &&
      (!keyword ||
        item.name.toLocaleLowerCase("vi").includes(keyword) ||
        (item.code ?? "").toLocaleLowerCase("vi").includes(keyword))
  )
}

export function countStoresByStatus(
  items: readonly SellerAccountStoreSummary[]
) {
  const counts: Record<StoreFilter, number> = {
    all: items.length,
    HoatDong: 0,
    TamDong: 0,
    BiKhoa: 0,
  }
  for (const item of items) counts[item.status] += 1
  return counts
}

type SellerErrorKind = "notOpen" | "forbidden" | "network" | "generic"

export interface SellerErrorInfo {
  kind: SellerErrorKind
  status?: number
  /** Mã lỗi nghiệp vụ trong `error.code` (vd. STORE_LIMIT_REACHED). */
  code?: string
  message?: string
  fieldErrors: Record<string, string>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

/**
 * Đọc lỗi từ transport axios (response.status, response.data.error) mà không
 * phụ thuộc kiểu AxiosError, để màn hình hiển thị đúng trạng thái và lỗi field.
 */
export function getSellerErrorInfo(error: unknown): SellerErrorInfo {
  const response = isRecord(error) ? error.response : undefined
  const status =
    isRecord(response) && typeof response.status === "number"
      ? response.status
      : undefined
  const body =
    isRecord(response) && isRecord(response.data)
      ? response.data.error
      : undefined
  const message =
    isRecord(body) && typeof body.message === "string"
      ? body.message
      : undefined
  const code =
    isRecord(body) && typeof body.code === "string" ? body.code : undefined
  const fieldErrors: Record<string, string> = {}
  const details =
    isRecord(body) && Array.isArray(body.details) ? body.details : []
  for (const detail of details) {
    if (
      isRecord(detail) &&
      typeof detail.field === "string" &&
      typeof detail.message === "string"
    ) {
      // Backend có thể trả đường dẫn dạng "body.name"; chỉ giữ tên field cuối.
      const field = detail.field.split(".").pop() ?? detail.field
      fieldErrors[field] ??= detail.message
    }
  }
  const kind: SellerErrorKind =
    status === undefined
      ? "network"
      : status === 404
        ? "notOpen"
        : status === 403
          ? "forbidden"
          : "generic"
  return { kind, status, code, message, fieldErrors }
}

/** Bật/tắt một ID trong danh sách có giới hạn số phần tử. */
export function toggleLimited(
  list: readonly string[],
  id: string,
  max: number
) {
  if (list.includes(id)) return list.filter((item) => item !== id)
  return list.length >= max ? [...list] : [...list, id]
}

/**
 * Khi đổi cửa hàng, chỉ giữ phân đoạn mục (vd. `/products/12/edit` →
 * `/products`) vì tài nguyên con thuộc cửa hàng cũ.
 */
export function switchStorePath(pathname: string) {
  const match = /^\/[^/]+/.exec(pathname)
  return match ? match[0] : "/"
}
