// Logic thuần cho các màn hình tương tác của kênh người bán (đánh giá, tin
// nhắn, thông báo, khiếu nại hoàn hàng). Không phụ thuộc React để kiểm thử độc lập.

import type {
  SellerNotificationsGetSellerNotificationQueryResult,
  SellerStoreReviewsListSellerReviewsQueryResult,
  SellerSupportCasesGetSellerCaseQueryResult,
  sellerStoreReviewsListSellerReviews,
} from "@shared/api-client/shop"

import type { SellerTone } from "@/components/seller/seller-helpers"

export type SellerReview =
  SellerStoreReviewsListSellerReviewsQueryResult["items"][number]
export type SellerReviewParams = NonNullable<
  Parameters<typeof sellerStoreReviewsListSellerReviews>[1]
>
export type SellerDisputeDetail = SellerSupportCasesGetSellerCaseQueryResult
export type SellerDisputeStatus = SellerDisputeDetail["status"]
export type SellerDisputeOutcome = NonNullable<SellerDisputeDetail["outcome"]>
export type SellerEvidenceParty =
  SellerDisputeDetail["evidence"][number]["submittedBy"]
type SellerNotificationDetail =
  SellerNotificationsGetSellerNotificationQueryResult
export type SellerNotificationType = SellerNotificationDetail["type"]
export type SellerNotificationTarget = NonNullable<
  SellerNotificationDetail["target"]
>

type SearchParams = Record<string, string | string[] | undefined>

const BIGINT_ID = /^[1-9][0-9]{0,18}$/

function single(params: SearchParams, key: string) {
  const value = params[key]
  return typeof value === "string" ? value : undefined
}

/* ---------- Đánh giá ---------- */

type ReviewKind = "product" | "store"

export interface ReviewFilters {
  kind?: ReviewKind
  rating?: number
  replied?: boolean
  productId?: string
}

/** Đọc bộ lọc đánh giá từ URL; bỏ giá trị không hợp lệ thay vì gửi sai lên API. */
export function parseReviewFilters(params: SearchParams): ReviewFilters {
  const kind = single(params, "kind")
  const rating = Number(single(params, "rating"))
  const replied = single(params, "replied")
  const productId = single(params, "product")
  const filters: ReviewFilters = {}
  if (kind === "product" || kind === "store") filters.kind = kind
  if (Number.isInteger(rating) && rating >= 1 && rating <= 5)
    filters.rating = rating
  if (replied === "true" || replied === "false")
    filters.replied = replied === "true"
  // Lọc sản phẩm chỉ có nghĩa với đánh giá sản phẩm.
  if (productId && BIGINT_ID.test(productId) && filters.kind !== "store")
    filters.productId = productId
  return filters
}

/** Tham số gọi S-032 từ bộ lọc và cursor hiện tại. */
export function reviewListParams(
  filters: ReviewFilters,
  limit: number,
  cursor?: string
): SellerReviewParams {
  return {
    limit,
    ...(cursor ? { cursor } : {}),
    ...(filters.kind ? { kind: filters.kind } : {}),
    ...(filters.rating ? { rating: filters.rating } : {}),
    ...(filters.replied !== undefined ? { replied: filters.replied } : {}),
    ...(filters.productId && filters.kind !== "store"
      ? { productId: filters.productId }
      : {}),
  }
}

/** Query URL của trang đánh giá (cửa hàng đang chọn nằm trong cookie phiên). */
export function reviewFilterQuery(filters: ReviewFilters) {
  const query: Record<string, string> = {}
  if (filters.kind) query.kind = filters.kind
  if (filters.rating) query.rating = String(filters.rating)
  if (filters.replied !== undefined) query.replied = String(filters.replied)
  if (filters.productId && filters.kind !== "store")
    query.product = filters.productId
  return query
}

/** Áp thay đổi bộ lọc; đổi sang đánh giá cửa hàng thì bỏ lọc sản phẩm. */
export function patchReviewFilters(
  filters: ReviewFilters,
  patch: Partial<ReviewFilters>
): ReviewFilters {
  const next = { ...filters, ...patch }
  for (const key of Object.keys(next) as (keyof ReviewFilters)[])
    if (next[key] === undefined) delete next[key]
  if (next.kind === "store") delete next.productId
  return next
}

/** Sản phẩm xuất hiện trong danh sách đánh giá, dùng làm lựa chọn lọc. */
export function reviewProductOptions(
  items: readonly Pick<SellerReview, "productId" | "productName">[],
  selected?: { productId: string; productName?: string | null }
) {
  const options = new Map<string, string>()
  if (selected)
    options.set(
      selected.productId,
      selected.productName ?? `#${selected.productId}`
    )
  for (const item of items)
    if (item.productId && !options.has(item.productId))
      options.set(item.productId, item.productName ?? `#${item.productId}`)
  return [...options].map(([productId, name]) => ({ productId, name }))
}

/* ---------- Tin nhắn ---------- */

/**
 * Màu huy hiệu tỷ lệ phản hồi (R-02). null khi chưa có hội thoại người mua
 * nhắn (mẫu số 0) nên hiển thị trung tính.
 */
export function responseRateTone(rate: number | null): SellerTone {
  if (rate === null) return "neutral"
  if (rate >= 80) return "green"
  if (rate >= 50) return "amber"
  return "red"
}

export type AutoReplyFormResult =
  | { ok: true; value: { enabled: boolean; message?: string } }
  | { ok: false; error: "required" | "tooLong" }

/**
 * Đầu vào PUT auto-reply: bật thì bắt buộc nội dung; tắt vẫn gửi nội dung
 * nếu có để lần bật sau không phải nhập lại.
 */
export function autoReplyInput(
  enabled: boolean,
  message: string,
  max: number
): AutoReplyFormResult {
  const trimmed = message.trim()
  if (trimmed.length > max) return { ok: false, error: "tooLong" }
  if (enabled && !trimmed) return { ok: false, error: "required" }
  return {
    ok: true,
    value: trimmed ? { enabled, message: trimmed } : { enabled },
  }
}

/** Query URL trang tin nhắn với hội thoại đang mở. */
export function messagesQuery(conversationId?: string) {
  return conversationId ? { c: conversationId } : {}
}

/* ---------- Thông báo ---------- */

const notificationTypeTones: Record<SellerNotificationType, SellerTone> = {
  DonHang: "green",
  ThanhToan: "green",
  HoanTien: "amber",
  TranhChap: "red",
  TinNhan: "neutral",
  HeThong: "neutral",
}

export function notificationTypeTone(type: SellerNotificationType) {
  return notificationTypeTones[type]
}

type Href = { pathname: string; query?: Record<string, string> }

/**
 * Đích điều hướng trong kênh người bán theo định dạng id từng kind
 * (NotificationTarget). `storeId` là gian hàng gắn với thông báo; thiếu khi
 * cần thì trả null thay vì dẫn tới trang sai cửa hàng.
 */
export function sellerNotificationHref(
  target: SellerNotificationTarget | null | undefined,
  storeId: string | null | undefined
): Href | null {
  if (!target) return null
  const store = storeId && BIGINT_ID.test(storeId) ? storeId : undefined
  const withStore = (pathname: string, extra?: Record<string, string>) =>
    store ? { pathname, query: { store, ...extra } } : null
  switch (target.kind) {
    case "order": {
      const [orderId = "", orderStore = "", ...rest] = target.id.split(":")
      if (
        rest.length ||
        !BIGINT_ID.test(orderId) ||
        !BIGINT_ID.test(orderStore)
      )
        return null
      return {
        pathname: `/orders/${orderId}`,
        query: { store: orderStore },
      }
    }
    case "case": {
      const match = /^dispute:([1-9][0-9]{0,18}):([1-9][0-9]{0,18})$/.exec(
        target.id
      )
      if (!match) return null
      // Thông báo có thể thuộc cửa hàng khác: `?store=` để proxy đổi cửa hàng.
      return {
        ...disputeHref(target.id),
        query: { store: match[2] as string },
      }
    }
    case "conversation": {
      const [, convStore = ""] = target.id.split(":")
      if (!/^[1-9][0-9]{0,18}:[1-9][0-9]{0,18}$/.test(target.id)) return null
      return {
        pathname: "/messages",
        query: { store: convStore, c: target.id },
      }
    }
    case "return":
      return withStore("/returns")
    case "review":
      return withStore("/reviews")
    case "wallet":
      return withStore("/wallet")
    case "product":
      return BIGINT_ID.test(target.id)
        ? withStore(`/products/${target.id}`)
        : null
    case "store":
      return BIGINT_ID.test(target.id)
        ? { pathname: "/store", query: { store: target.id } }
        : null
    default:
      return null
  }
}

/* ---------- Khiếu nại hoàn hàng ---------- */

const DISPUTE_ID = /^dispute:[1-9][0-9]{0,18}:[1-9][0-9]{0,18}$/

export function isDisputeId(value: string) {
  return DISPUTE_ID.test(value)
}

/** Đường dẫn chi tiết tranh chấp (ID có dấu `:` nên mã hóa). */
export function disputeHref(caseId: string) {
  return { pathname: `/disputes/${encodeURIComponent(caseId)}` }
}

export function parseDisputeStatus(
  params: SearchParams
): SellerDisputeStatus | undefined {
  const status = single(params, "status")
  return status === "ChoXuLy" || status === "DaXuLy" ? status : undefined
}

const disputeStatusTones: Record<SellerDisputeStatus, SellerTone> = {
  ChoXuLy: "amber",
  DaXuLy: "neutral",
}

export function disputeStatusTone(status: SellerDisputeStatus) {
  return disputeStatusTones[status]
}

// Góc nhìn người bán: shop thắng là kết quả tích cực.
const outcomeTones: Record<SellerDisputeOutcome, SellerTone> = {
  NguoiBanThang: "green",
  NguoiMuaThang: "red",
}

export function disputeOutcomeTone(outcome: SellerDisputeOutcome) {
  return outcomeTones[outcome]
}

const partyTones: Record<SellerEvidenceParty, SellerTone> = {
  CuaHang: "green",
  NguoiMua: "amber",
  NhanVien: "neutral",
}

export function evidencePartyTone(party: SellerEvidenceParty) {
  return partyTones[party]
}
