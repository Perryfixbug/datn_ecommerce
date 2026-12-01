import type {
  SellerOrdersGetSellerOrderQueryResult,
  SellerOrdersGetSellerReturnQueryResult,
  SellerOrdersListSellerOrdersQueryResult,
  SellerReturnsListSellerReturnsQueryResult,
} from "@shared/api-client/shop"
import * as shop from "@shared/api-contract/shop"

import type { SellerTone } from "@/components/seller/seller-helpers"

// Kiểu suy ra từ kết quả hook được sinh (model không được re-export).
type SellerOrderSummary =
  SellerOrdersListSellerOrdersQueryResult["items"][number]
export type SellerOrderDetail = SellerOrdersGetSellerOrderQueryResult
export type ShopOrderStatus = SellerOrderSummary["status"]
export type PaymentMethod = SellerOrderSummary["paymentMethod"]
export type SellerOrderAction = SellerOrderDetail["availableActions"][number]
export type OrderEvent = SellerOrderDetail["timeline"][number]
export type SellerReturnSummary =
  SellerReturnsListSellerReturnsQueryResult["items"][number]
export type SellerReturnDetail = SellerOrdersGetSellerReturnQueryResult
export type ReturnStatus = SellerReturnSummary["status"]

// Record buộc khai báo đủ mọi giá trị enum; giá trị mới sau codegen báo lỗi kiểu.
// Thứ tự khóa cũng là thứ tự tab trạng thái trên màn hình.
const orderStatusTones: Record<ShopOrderStatus, SellerTone> = {
  ChoXacNhan: "amber",
  DangChuanBi: "amber",
  DangGiao: "green",
  DaGiao: "green",
  DaNhan: "green",
  DaHuy: "red",
  DangHoanHang: "amber",
  DaHoanTien: "neutral",
}

const returnStatusTones: Record<ReturnStatus, SellerTone> = {
  ChoNguoiBan: "amber",
  ChoGuiTra: "neutral",
  DangGuiTra: "amber",
  DangTranhChap: "red",
  HoanTat: "green",
  TuChoi: "neutral",
  DaHuy: "neutral",
}

const paymentMethodLabels: Record<PaymentMethod, true> = {
  COD: true,
  QR: true,
  Vi: true,
}

export const orderStatuses = Object.keys(orderStatusTones) as ShopOrderStatus[]
export const returnStatuses = Object.keys(returnStatusTones) as ReturnStatus[]
export const paymentMethods = Object.keys(
  paymentMethodLabels
) as PaymentMethod[]

export function orderStatusTone(status: ShopOrderStatus) {
  return orderStatusTones[status]
}

export function returnStatusTone(status: ReturnStatus) {
  return returnStatusTones[status]
}

export const ORDER_PAGE_SIZE = 10
export const RETURN_PAGE_SIZE = 10

type RawParam = string | string[] | undefined

function single(value: RawParam) {
  return typeof value === "string" ? value : undefined
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

/** Ngày thuần YYYY-MM-DD hợp lệ (vd. loại 2026-02-30). */
export function parseDate(value: RawParam) {
  const raw = single(value)
  const match = raw ? DATE_PATTERN.exec(raw) : null
  if (!raw || !match) return undefined
  const date = new Date(Date.UTC(+match[1]!, +match[2]! - 1, +match[3]!))
  return date.toISOString().slice(0, 10) === raw ? raw : undefined
}

function parseCursor(value: RawParam) {
  const parsed =
    shop.SellerOrdersListSellerOrdersQueryParams.shape.cursor.safeParse(
      single(value)
    )
  return parsed.success ? parsed.data : undefined
}

function parseSearch(value: RawParam, max: number) {
  const raw = single(value)?.trim() ?? ""
  return raw ? raw.slice(0, max) : undefined
}

export interface OrderFilters {
  status?: ShopOrderStatus
  search?: string
  from?: string
  to?: string
  paymentMethod?: PaymentMethod
  cursor?: string
}

/** Đọc bộ lọc danh sách đơn từ URL; bỏ giá trị không hợp lệ thay vì gửi lên API. */
export function parseOrderFilters(
  params: Record<string, RawParam>
): OrderFilters {
  const query = shop.SellerOrdersListSellerOrdersQueryParams.shape
  const status = query.status.safeParse(single(params.status))
  const payment = query.paymentMethod.safeParse(single(params.payment))
  let from = parseDate(params.from)
  let to = parseDate(params.to)
  // Khoảng ngày đảo ngược được hoán đổi để vẫn ra kết quả hợp lý.
  if (from && to && from > to) [from, to] = [to, from]
  return {
    status: status.success ? status.data : undefined,
    search: parseSearch(
      params.q,
      shop.sellerOrdersListSellerOrdersQuerySearchMax
    ),
    from,
    to,
    paymentMethod: payment.success ? payment.data : undefined,
    cursor: parseCursor(params.cursor),
  }
}

export interface ReturnFilters {
  status?: ReturnStatus
  search?: string
  cursor?: string
}

export function parseReturnFilters(
  params: Record<string, RawParam>
): ReturnFilters {
  const status =
    shop.SellerReturnsListSellerReturnsQueryParams.shape.status.safeParse(
      single(params.status)
    )
  return {
    status: status.success ? status.data : undefined,
    search: parseSearch(
      params.q,
      shop.sellerReturnsListSellerReturnsQuerySearchMax
    ),
    cursor: parseCursor(params.cursor),
  }
}

/** Tham số gọi API danh sách đơn (khóa query ổn định: không có khóa undefined). */
export function orderListParams(filters: OrderFilters, limit: number) {
  return {
    limit,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.search ? { search: filters.search } : {}),
    ...(filters.from ? { from: filters.from } : {}),
    ...(filters.to ? { to: filters.to } : {}),
    ...(filters.paymentMethod ? { paymentMethod: filters.paymentMethod } : {}),
    ...(filters.cursor ? { cursor: filters.cursor } : {}),
  }
}

export function returnListParams(filters: ReturnFilters, limit: number) {
  return {
    limit,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.search ? { search: filters.search } : {}),
    ...(filters.cursor ? { cursor: filters.cursor } : {}),
  }
}

/** Query URL của trang danh sách đơn; luôn giữ `store`, bỏ giá trị trống. */
export function orderListQuery(storeId: string, filters: OrderFilters) {
  const query: Record<string, string> = { store: storeId }
  if (filters.status) query.status = filters.status
  if (filters.search) query.q = filters.search
  if (filters.from) query.from = filters.from
  if (filters.to) query.to = filters.to
  if (filters.paymentMethod) query.payment = filters.paymentMethod
  if (filters.cursor) query.cursor = filters.cursor
  return query
}

export function returnListQuery(storeId: string, filters: ReturnFilters) {
  const query: Record<string, string> = { store: storeId }
  if (filters.status) query.status = filters.status
  if (filters.search) query.q = filters.search
  if (filters.cursor) query.cursor = filters.cursor
  return query
}

export function hasOrderFilters(filters: OrderFilters) {
  return Boolean(
    filters.status ||
    filters.search ||
    filters.from ||
    filters.to ||
    filters.paymentMethod
  )
}

const vndFormat = new Intl.NumberFormat("vi-VN")

/** Tiền VND dạng chuỗi số nguyên (giữ chính xác bằng BigInt). */
export function formatVnd(amount: string) {
  try {
    return `${vndFormat.format(BigInt(amount))}₫`
  } catch {
    return amount
  }
}

const TIME_ZONE = "Asia/Ho_Chi_Minh"

/** Thời điểm theo giờ nghiệp vụ Việt Nam; null/không hợp lệ trả "—". */
export function formatDateTime(
  value: string | null | undefined,
  locale: string
) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return new Intl.DateTimeFormat(locale, {
    timeZone: TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date)
}

/** Ngày thuần YYYY-MM-DD hiển thị dd/mm/yyyy, không qua múi giờ. */
export function formatPlainDate(value: string | null | undefined) {
  const match = value ? DATE_PATTERN.exec(value) : null
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "—"
}

/** Hạn đã qua so với thời điểm `now`. */
export function isPastDeadline(deadline: string | null, now: number) {
  if (!deadline) return false
  const time = new Date(deadline).getTime()
  return !Number.isNaN(time) && time < now
}

export function hasAction(
  actions: readonly SellerOrderAction[] | undefined,
  action: SellerOrderAction
) {
  return actions?.includes(action) ?? false
}

export type FieldIssue = "required" | "tooLong" | "invalid" | "tooMany"

/** Lý do từ chối đơn: bắt buộc, giới hạn theo hợp đồng (R-12). */
export function validateRejectReason(reason: string): FieldIssue | undefined {
  const value = reason.trim()
  if (!value) return "required"
  if (value.length > shop.sellerOrdersRejectSellerOrderBodyReasonMax)
    return "tooLong"
  return undefined
}

/** Mã vận đơn tùy chọn: rỗng → không gửi. */
export function validateTrackingCode(code: string): FieldIssue | undefined {
  const value = code.trim()
  if (!value) return undefined
  if (
    value.length >
    shop.sellerOrdersUpdateSellerShipmentStatusBodyTrackingCodeMax
  )
    return "tooLong"
  return shop.sellerOrdersUpdateSellerShipmentStatusBodyTrackingCodeRegExp.test(
    value
  )
    ? undefined
    : "invalid"
}

export function shipmentPayload(trackingCode: string) {
  const value = trackingCode.trim()
  return {
    status: "DangGiao" as const,
    ...(value ? { trackingCode: value } : {}),
  }
}

/** Tổng bằng chứng của cả hồ sơ hoàn hàng (R-19). */
export const CASE_EVIDENCE_LIMIT = 6

/** Số URL shop còn được thêm: tổng hồ sơ ≤ 6 và mỗi lần gửi ≤ giới hạn hợp đồng. */
export function remainingEvidenceSlots(buyerEvidenceCount: number) {
  return Math.max(
    0,
    Math.min(
      shop.sellerOrdersRefuseSellerReturnBodyEvidenceUrlsMax,
      CASE_EVIDENCE_LIMIT - buyerEvidenceCount
    )
  )
}

export interface RefusalIssues {
  reason?: FieldIssue
  evidence?: FieldIssue
}

/** Kiểm tra form từ chối hoàn hàng trước khi gửi (R-24). */
export function validateRefusal(
  reason: string,
  urls: readonly string[],
  maxUrls: number
): RefusalIssues {
  const issues: RefusalIssues = {}
  const value = reason.trim()
  if (!value) issues.reason = "required"
  else if (value.length > shop.sellerOrdersRefuseSellerReturnBodyReasonMax)
    issues.reason = "tooLong"
  if (urls.length > maxUrls) issues.evidence = "tooMany"
  else if (
    urls.some(
      (url) =>
        url.length >
          shop.sellerOrdersRefuseSellerReturnBodyEvidenceUrlsItemMax ||
        !shop.sellerOrdersRefuseSellerReturnBodyEvidenceUrlsItemRegExp.test(url)
    )
  )
    issues.evidence = "invalid"
  return issues
}

export function refusalPayload(reason: string, urls: readonly string[]) {
  return {
    reason: reason.trim(),
    ...(urls.length ? { evidenceUrls: [...urls] } : {}),
  }
}

/** Đường dẫn ảnh/video bằng chứng: video hiển thị dạng liên kết. */
export function isVideoUrl(url: string) {
  return /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(url)
}
