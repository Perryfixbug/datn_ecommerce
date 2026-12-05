import { money } from "@/lib/shop-preview-contract"

import type { OrderStatus, ReturnStatus } from "./commerce-types"

// Helper thuần dùng chung cho đặt hàng, đơn hàng, ví và thông báo của người mua.

export function formatMoney(value: string | bigint) {
  return money.format(typeof value === "bigint" ? value : BigInt(value))
}

/** Chữ viết tắt cho huy hiệu cửa hàng, ví dụ "Nhà Gỗ" → "NG". */
export function storeInitials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const letters =
    words.length > 1
      ? words.slice(0, 2).map((word) => word[0])
      : [...(words[0] ?? "")].slice(0, 2)
  return letters.join("").toUpperCase()
}

/** Ảnh http(s) hoặc đường dẫn nội bộ `/…`; chặn URL lạ để không chèn vào CSS. */
export function safeImageUrl(value: string | null | undefined) {
  return value && /^(https?:\/\/|\/(?!\/))/i.test(value) ? value : null
}

export type { OrderStatus } from "./commerce-types"

export const ORDER_STAGES = [
  "ChoXacNhan",
  "DangChuanBi",
  "DangGiao",
  "DaGiao",
  "DaNhan",
] as const satisfies readonly OrderStatus[]

/**
 * Vị trí của trạng thái trên thanh tiến trình. Đơn hủy hiển thị ở bước đầu
 * với dấu hủy; hoàn hàng/hoàn tiền không nằm trên thanh tiến trình.
 */
export function orderProgress(
  status: OrderStatus
): { active: number; cancelled: boolean } | null {
  if (status === "DaHuy") return { active: 0, cancelled: true }
  const active = (ORDER_STAGES as readonly OrderStatus[]).indexOf(status)
  return active === -1 ? null : { active, cancelled: false }
}

const statusTones = {
  ChoXacNhan: "success",
  DangChuanBi: "success",
  DangGiao: "success",
  DaGiao: "success",
  DaNhan: "success",
  DaHuy: "danger",
  DangHoanHang: "success",
  DaHoanTien: "neutral",
} as const satisfies Record<OrderStatus, "success" | "danger" | "neutral">

export function statusTone(status: OrderStatus) {
  return statusTones[status]
}

/** Danh sách trạng thái đơn shop theo thứ tự tab lọc, kiểm tra đủ theo kiểu sinh. */
export const ORDER_STATUSES = Object.keys(statusTones) as OrderStatus[]

const returnTones = {
  ChoNguoiBan: "success",
  ChoGuiTra: "success",
  DangGuiTra: "success",
  DangTranhChap: "danger",
  HoanTat: "neutral",
  TuChoi: "danger",
  DaHuy: "neutral",
} as const satisfies Record<ReturnStatus, "success" | "danger" | "neutral">

export function returnTone(status: ReturnStatus) {
  return returnTones[status]
}

export const RETURN_STATUSES = Object.keys(returnTones) as ReturnStatus[]

const TIME_ZONE = "Asia/Ho_Chi_Minh"
const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})
const timeFormat = new Intl.DateTimeFormat("vi-VN", {
  timeZone: TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
})

/** Phân loại thời điểm thông báo theo ngày tại Việt Nam. */
export function notificationDay(value: string, now: Date = new Date()) {
  const date = new Date(value)
  const day = dayFormat.format(date)
  const time = timeFormat.format(date)
  if (day === dayFormat.format(now)) return { kind: "today" as const, time }
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000)
  if (day === dayFormat.format(yesterday))
    return { kind: "yesterday" as const, time }
  return { kind: "other" as const, time }
}

const dateTimeFormat = new Intl.DateTimeFormat("vi-VN", {
  timeZone: TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
})

/** Thời điểm hiển thị theo giờ Việt Nam, dạng "24/11/2026 · 10:00". */
export function formatDateTime(value: string | null | undefined) {
  if (!value) return ""
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const parts = Object.fromEntries(
    dateTimeFormat.formatToParts(date).map((part) => [part.type, part.value])
  )
  return `${parts.day}/${parts.month}/${parts.year} · ${parts.hour}:${parts.minute}`
}

/** Ngày thuần YYYY-MM-DD → DD/MM/YYYY. */
export function formatDate(value: string | null | undefined) {
  const match = value ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null
  return match ? `${match[3]}/${match[2]}/${match[1]}` : (value ?? "")
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

/** Lấy mã HTTP từ lỗi axios của client sinh tự động, nếu có. */
export function errorStatus(error: unknown) {
  if (!isRecord(error) || !isRecord(error.response)) return undefined
  const status = error.response.status
  return typeof status === "number" ? status : undefined
}

type FailureKind =
  | "notOpen"
  | "unauthorized"
  | "forbidden"
  | "conflict"
  | "invalid"
  | "server"
  | "network"

export interface CommerceFailure {
  kind: FailureKind
  status?: number
  /** `error.code` của envelope chung, ví dụ CHECKOUT_EXPIRED. */
  code?: string
  /** `error.message` do backend trả về. */
  message?: string
  /** Body nguyên văn để đọc thêm trường riêng như `quote` của 409. */
  body?: Record<string, unknown>
}

/**
 * Chuẩn hóa lỗi từ client axios sinh tự động. 404 không có mã nghiệp vụ
 * (không có envelope, hoặc filter API bọc NotFound mặc định của Nest thành
 * INTERNAL_ERROR) nghĩa là route chưa có handler ("API nghiệp vụ chưa được
 * mở"); 404 có mã nghiệp vụ là lỗi thật, ví dụ đơn không thuộc người mua.
 */
export function readFailure(error: unknown): CommerceFailure {
  const status = errorStatus(error)
  const response =
    isRecord(error) && isRecord(error.response) ? error.response : undefined
  const body = response && isRecord(response.data) ? response.data : undefined
  const envelope = body && isRecord(body.error) ? body.error : undefined
  const code =
    envelope && typeof envelope.code === "string" ? envelope.code : undefined
  const message =
    envelope &&
    code !== "INTERNAL_ERROR" &&
    typeof envelope.message === "string" &&
    envelope.message.trim()
      ? envelope.message
      : undefined
  let kind: FailureKind
  if (status === undefined || status === 0) kind = "network"
  else if (status === 404)
    kind = code && code !== "INTERNAL_ERROR" ? "invalid" : "notOpen"
  else if (status === 401) kind = "unauthorized"
  else if (status === 403) kind = "forbidden"
  else if (status === 409) kind = "conflict"
  else if (status >= 500) kind = "server"
  else kind = "invalid"
  return { kind, status, code, message, body }
}

/**
 * Câu báo lỗi hiển thị: ưu tiên thông báo của backend cho lỗi nghiệp vụ,
 * dùng câu chung cho route chưa mở, phiên hết hạn hoặc lỗi máy chủ.
 */
export function failureText(
  failure: CommerceFailure,
  text: (
    key: "apiUnavailable" | "unauthorized" | "forbidden" | "failed"
  ) => string
) {
  switch (failure.kind) {
    case "notOpen":
      return text("apiUnavailable")
    case "unauthorized":
      return text("unauthorized")
    case "forbidden":
      return failure.message ?? text("forbidden")
    case "server":
      // GHN chưa tính được phí giao hoặc VNPay chưa cấu hình: hiện lý do cụ thể.
      return failure.code === "SHIPPING_UNAVAILABLE" ||
        failure.code === "PAYMENT_UNAVAILABLE"
        ? (failure.message ?? text("failed"))
        : text("failed")
    case "network":
      return text("failed")
    default:
      return failure.message ?? text("failed")
  }
}
