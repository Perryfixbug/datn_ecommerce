// Bản sao rút gọn của `apps/storefront/components/engage/engage-helpers.ts`
// (cùng `safeImageUrl` của commerce-helpers) cho các màn hình tương tác của
// người bán. Logic thuần, không phụ thuộc React để kiểm thử độc lập. Khi sửa
// quy tắc chung, cập nhật cả hai ứng dụng.

import { readAccountApiError } from "@/lib/validation/account-api-error"

/** Trạng thái lỗi hiển thị chung cho các màn hình engage. */
type EngageErrorKind =
  | "notOpen"
  | "unauthorized"
  | "conflict"
  | "network"
  | "other"

interface EngageError {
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
type UrlListResult =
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

/** Giải mã tham số route an toàn (Next có thể giữ nguyên dạng mã hóa). */
export function decodeRouteParam(value: string) {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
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

/** Chỉ hiển thị ảnh có URL http(s); giá trị khác trả null. */
export function safeImageUrl(value: string | null | undefined) {
  return value && /^https?:\/\//i.test(value) ? value : null
}
