// Logic thuần cho các màn hình tương tác người mua (đánh giá, nhắn tin, thông
// báo, hỗ trợ). Không phụ thuộc React để kiểm thử độc lập.

import {
  casePath,
  orderPath,
  productPath,
  storePath,
} from "@shared/ui/lib/public-refs"

import { readAccountApiError } from "@/lib/validation/account-api-error"

/** Trạng thái lỗi hiển thị chung cho các màn hình engage. */
type EngageErrorKind =
  | "notOpen"
  | "unauthorized"
  | "conflict"
  | "network"
  | "other"

export interface EngageError {
  kind: EngageErrorKind
  status?: number
  code?: string
  message?: string
}

/** Chuẩn hóa lỗi axios từ client sinh tự động. */
export function readEngageError(error: unknown): EngageError {
  const parsed = readAccountApiError(error)
  const code = readErrorCode(error)
  const kind: EngageErrorKind =
    parsed.kind === "notOpen"
      ? "notOpen"
      : parsed.kind === "unauthorized"
        ? "unauthorized"
        : parsed.kind === "network"
          ? "network"
          : parsed.status === 409
            ? "conflict"
            : "other"
  return { kind, status: parsed.status, code, message: parsed.message }
}

function readErrorCode(error: unknown) {
  if (typeof error !== "object" || error === null) return undefined
  const data = (error as { response?: { data?: unknown } }).response?.data
  if (typeof data !== "object" || data === null) return undefined
  const body = (data as { error?: unknown }).error
  if (typeof body !== "object" || body === null) return undefined
  const code = (body as { code?: unknown }).code
  return typeof code === "string" ? code : undefined
}

/** Kết quả phân tích danh sách URL người dùng nhập mỗi dòng một URL. */
export type UrlListResult =
  | { ok: true; urls: string[] }
  | { ok: false; reason: "tooMany" | "invalid"; urls: string[] }

/**
 * Tách URL theo dòng/dấu phẩy, bỏ dòng trống và trùng, rồi kiểm tra theo giới
 * hạn của hợp đồng (số lượng, độ dài, mẫu https hoặc đường dẫn nội bộ).
 */
export function parseUrlList(
  text: string,
  limits: { max: number; itemMax: number; pattern: RegExp }
): UrlListResult {
  const urls = [
    ...new Set(
      text
        .split(/[\n,]/)
        .map((value) => value.trim())
        .filter(Boolean)
    ),
  ]
  if (urls.length > limits.max) return { ok: false, reason: "tooMany", urls }
  const invalid = urls.some(
    (url) => url.length > limits.itemMax || !limits.pattern.test(url)
  )
  if (invalid) return { ok: false, reason: "invalid", urls }
  return { ok: true, urls }
}

/** Nội dung văn bản hợp lệ: có ký tự khác khoảng trắng và không vượt giới hạn. */
export function validText(value: string, max: number) {
  const trimmed = value.trim()
  return trimmed.length > 0 && trimmed.length <= max
}

/** Điểm sao nguyên 1–5. */
export function validRating(value: number) {
  return Number.isInteger(value) && value >= 1 && value <= 5
}

/** Thanh phân bố sao từ 5 xuống 1, kèm phần trăm làm tròn. */
export function ratingRows(breakdown: {
  one: number
  two: number
  three: number
  four: number
  five: number
}) {
  const counts = [
    [5, breakdown.five],
    [4, breakdown.four],
    [3, breakdown.three],
    [2, breakdown.two],
    [1, breakdown.one],
  ] as const
  const total = counts.reduce((sum, [, count]) => sum + count, 0)
  return counts.map(([stars, count]) => ({
    stars,
    count,
    percent: total ? Math.round((count / total) * 100) : 0,
  }))
}

/** Hiển thị điểm trung bình một chữ số thập phân theo locale. */
export function formatAverage(value: number | null, locale: string) {
  if (value === null) return null
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value)
}

/** Ký tự đại diện của tên người đánh giá/gian hàng. */
export function initialOf(name: string) {
  return name.trim().charAt(0).toLocaleUpperCase("vi") || "?"
}

/**
 * Chồng cursor cho phân trang trước/sau trên API chỉ có `nextCursor`.
 * Phần tử đầu luôn là `undefined` (trang đầu).
 */
export type CursorStack = (string | undefined)[]

export function nextCursorStack(stack: CursorStack, nextCursor: string) {
  return [...stack, nextCursor]
}

export function previousCursorStack(stack: CursorStack) {
  return stack.length > 1 ? stack.slice(0, -1) : stack
}

/** Đầu vào mở hội thoại: đúng một trong hai trường, ưu tiên productId. */
export function contactInput({
  storeId,
  productId,
}: {
  storeId?: string
  productId?: string
}) {
  if (productId) return { productId }
  if (storeId) return { storeId }
  return null
}

/** Tham số URL chọn hội thoại trên trang tin nhắn: mã gian hàng công khai. */
export const CONVERSATION_PARAM = "shop"

/**
 * Đường dẫn hội thoại trên trang tin nhắn theo mã gian hàng (mỗi người mua có
 * tối đa một hội thoại với một gian hàng), không lộ id hội thoại.
 */
export function conversationHref(storeCode: string) {
  return `/messages?${CONVERSATION_PARAM}=${encodeURIComponent(storeCode)}`
}

/** Giải mã tham số route an toàn (Next có thể giữ nguyên dạng mã hóa). */
export function decodeRouteParam(value: string) {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

const bigintId = /^[1-9][0-9]{0,18}$/

/**
 * Đích điều hướng của thông báo theo mã công khai của từng kind (xem
 * NotificationTarget.code/name): đơn, hoàn hàng và đánh giá mở chi tiết đơn
 * shop; hội thoại chọn theo mã gian hàng. Thiếu mã hoặc kind chưa có màn hình
 * người mua (ví) trả null.
 */
export function notificationTargetHref(
  target:
    | { kind: string; code: string | null; name: string | null }
    | null
    | undefined
) {
  const code = target?.code
  if (!target || !code) return null
  switch (target.kind) {
    case "order":
    case "return":
    case "review":
      return orderPath(code)
    case "conversation":
      return conversationHref(code)
    case "case":
      return casePath(code)
    case "product":
      return productPath({ name: target.name ?? "", code })
    case "store":
      return storePath({ name: target.name ?? "", code })
    default:
      return null
  }
}

/** Số URL bằng chứng còn được gửi cho cả hồ sơ (tối đa `max`, mặc định 6). */
export function remainingEvidenceSlots(
  evidence: readonly { urls: readonly string[] }[],
  max = 6
) {
  const used = evidence.reduce((sum, entry) => sum + entry.urls.length, 0)
  return Math.max(0, max - used)
}

/** Tin nhắn API trả mới nhất trước; hiển thị theo thứ tự thời gian tăng dần. */
export function chronological<T>(pages: readonly { items: readonly T[] }[]) {
  return pages.flatMap((page) => page.items).reverse()
}

/** Đầu vào khiếu nại từ form: bỏ storeId rỗng, URL rỗng. */
export function complaintInput(values: {
  orderId: string
  storeId: string
  content: string
  evidenceUrls: string[]
}) {
  const storeId = values.storeId.trim()
  return {
    orderId: values.orderId.trim(),
    ...(storeId ? { storeId } : {}),
    content: values.content.trim(),
    ...(values.evidenceUrls.length
      ? { evidenceUrls: values.evidenceUrls }
      : {}),
  }
}

/** Đầu vào bổ sung bằng chứng: cần ghi chú hoặc ít nhất một URL. */
export function evidenceInput(values: {
  note: string
  evidenceUrls: string[]
}) {
  const note = values.note.trim()
  if (!note && !values.evidenceUrls.length) return null
  return {
    ...(note ? { note } : {}),
    ...(values.evidenceUrls.length
      ? { evidenceUrls: values.evidenceUrls }
      : {}),
  }
}

export function isBigintId(value: string) {
  return bigintId.test(value.trim())
}
