import type {
  SellerAnalyticsGetOverviewQueryResult,
  SellerOrdersListSellerOrdersQueryResult,
  SellerShortVideosCreateMutationBody,
  SellerShortVideosGetShortVideoQueryResult,
  SellerWalletListTransactionsQueryResult,
  StoreVouchersCreateMutationBody,
  StoreVouchersGetVoucherQueryResult,
} from "@shared/api-client/shop"
import * as shop from "@shared/api-contract/shop"

import { getSellerErrorInfo, type SellerTone } from "../seller/seller-helpers"

// Logic thuần cho màn thống kê, ví, voucher và video ngắn của kênh người bán.
// Kiểu lấy từ client sinh tự động; ràng buộc đầu vào dùng schema Zod sinh từ TypeSpec.

export type StoreVoucher = StoreVouchersGetVoucherQueryResult
export type VoucherStatus = StoreVoucher["status"]
type VoucherDiscountType = StoreVoucher["discountType"]
export type VoucherInput = StoreVouchersCreateMutationBody
export type ShortVideo = SellerShortVideosGetShortVideoQueryResult
export type ShortVideoInput = SellerShortVideosCreateMutationBody
type ShopOrderSummary = SellerOrdersListSellerOrdersQueryResult["items"][number]
export type ShopOrderStatus = ShopOrderSummary["status"]
type WalletTransaction =
  SellerWalletListTransactionsQueryResult["items"][number]
export type WalletTransactionStatus = WalletTransaction["status"]
export type TodoCounts = SellerAnalyticsGetOverviewQueryResult["todo"]

// ---------------------------------------------------------------------------
// Kỳ thống kê (R-22): Hôm nay, 7 ngày, 30 ngày (mặc định) hoặc tùy chọn.

export const PERIOD_KEYS = [
  "today",
  "last7Days",
  "last30Days",
  "custom",
] as const
export type PeriodKey = (typeof PERIOD_KEYS)[number]
export const DEFAULT_PERIOD: PeriodKey = "last30Days"

export interface PeriodSelection {
  key: PeriodKey
  /** Ngày bắt đầu YYYY-MM-DD (chỉ với custom), bao gồm. */
  from?: string
  /** Ngày kết thúc YYYY-MM-DD (chỉ với custom), bao gồm. */
  to?: string
}

export interface AnalyticsPeriodParams {
  period?: Exclude<PeriodKey, "custom">
  from?: string
  to?: string
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const VN_OFFSET = "+07:00"

export function isDateString(value: unknown): value is string {
  if (typeof value !== "string" || !DATE_PATTERN.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  )
}

function isPeriodKey(value: unknown): value is PeriodKey {
  return PERIOD_KEYS.includes(value as PeriodKey)
}

/** Đọc kỳ từ query URL (`period`, `from`, `to`); giá trị lạ trả về mặc định 30 ngày. */
export function parsePeriodSelection(
  get: (name: string) => string | null | undefined
): PeriodSelection {
  const key = get("period")
  if (!isPeriodKey(key)) return { key: DEFAULT_PERIOD }
  if (key !== "custom") return { key }
  const from = get("from")
  const to = get("to")
  return {
    key,
    ...(isDateString(from) ? { from } : {}),
    ...(isDateString(to) ? { to } : {}),
  }
}

/** Query URL tương ứng kỳ đang chọn; kỳ mặc định không ghi lên URL. */
export function periodSearch(selection: PeriodSelection) {
  const query: Record<string, string> = {}
  if (selection.key === DEFAULT_PERIOD) return query
  query.period = selection.key
  if (selection.key === "custom") {
    if (selection.from) query.from = selection.from
    if (selection.to) query.to = selection.to
  }
  return query
}

/** Ngày lịch kế tiếp của chuỗi YYYY-MM-DD. */
export function nextDate(value: string) {
  const date = new Date(`${value}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + 1)
  return date.toISOString().slice(0, 10)
}

/** Ngày hiện tại theo Asia/Ho_Chi_Minh, dạng YYYY-MM-DD. */
export function vietnamToday(now: Date = new Date()) {
  return new Date(now.getTime() + 7 * 3600_000).toISOString().slice(0, 10)
}

/**
 * Tham số kỳ gửi API. Khoảng tùy chọn tính theo giờ Việt Nam: từ 00:00 ngày
 * đầu tới 00:00 ngày sau ngày cuối, không vượt thời điểm hiện tại. Khoảng
 * chưa đủ/không hợp lệ trả undefined để màn hình chưa gọi API.
 */
export function periodParams(
  selection: PeriodSelection,
  now: Date = new Date()
): AnalyticsPeriodParams | undefined {
  if (selection.key !== "custom") return { period: selection.key }
  const { from, to } = selection
  if (!isDateString(from) || !isDateString(to) || from > to) return undefined
  const start = `${from}T00:00:00${VN_OFFSET}`
  const endDay = `${nextDate(to)}T00:00:00${VN_OFFSET}`
  const startMs = new Date(start).getTime()
  if (startMs >= now.getTime()) return undefined
  const end =
    new Date(endDay).getTime() > now.getTime() ? now.toISOString() : endDay
  return { from: start, to: end }
}

// ---------------------------------------------------------------------------
// So sánh kỳ trước và định dạng số.

export type Trend = "up" | "down" | "flat"

/** Thay đổi tương đối so với kỳ trước; kỳ trước bằng 0 mà kỳ này khác 0 thì không tính được. */
export function percentChange(
  current: string | number,
  previous: string | number
): number | null {
  const cur = Number(current)
  const prev = Number(previous)
  if (!Number.isFinite(cur) || !Number.isFinite(prev)) return null
  if (prev === 0) return cur === 0 ? 0 : null
  return (cur - prev) / Math.abs(prev)
}

/** Chênh lệch tỷ lệ (đơn vị 0–1) giữa hai kỳ; thiếu một bên trả null. */
export function ratioChange(
  current: number | null | undefined,
  previous: number | null | undefined
) {
  if (current == null || previous == null) return null
  return current - previous
}

export function trendOf(change: number | null | undefined): Trend | null {
  if (change == null) return null
  if (Math.abs(change) < 1e-9) return "flat"
  return change > 0 ? "up" : "down"
}

const vndFormatter = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
  maximumFractionDigits: 0,
})

/** Định dạng chuỗi số VND (có thể âm) theo tiền Việt; chuỗi lỗi hiển thị "—". */
export function formatVnd(value: string | null | undefined) {
  if (value == null || !/^-?\d+$/.test(value)) return "—"
  return vndFormatter.format(BigInt(value))
}

/** Rút gọn số tiền cho trục biểu đồ (1,2tr; 350k). */
export function compactVnd(value: number) {
  const abs = Math.abs(value)
  if (abs >= 1e9) return `${trimNumber(value / 1e9)}tỷ`
  if (abs >= 1e6) return `${trimNumber(value / 1e6)}tr`
  if (abs >= 1e3) return `${trimNumber(value / 1e3)}k`
  return String(value)
}

function trimNumber(value: number) {
  return String(Math.round(value * 10) / 10).replace(".", ",")
}

export function formatRatio(value: number | null | undefined, locale = "vi") {
  if (value == null) return "—"
  return new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: 1,
  }).format(value)
}

// ---------------------------------------------------------------------------
// Biểu đồ cột tăng trưởng (SVG/CSS thuần).

/** Trần trục tròn theo bậc 1/2/5 × 10^n để vạch chia dễ đọc. */
export function niceMax(value: number) {
  if (!Number.isFinite(value) || value <= 0) return 1
  const exponent = 10 ** Math.floor(Math.log10(value))
  const fraction = value / exponent
  const step = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10
  return step * exponent
}

/** Chiều cao cột theo phần trăm trần trục; giá trị âm (hoàn tiền) hiển thị 0. */
export function barPercent(value: number, max: number) {
  if (max <= 0 || value <= 0) return 0
  return Math.min(100, (value / max) * 100)
}

/** Chọn tối đa `count` nhãn trục X trải đều (luôn gồm điểm đầu và cuối). */
export function axisLabelIndexes(length: number, count = 5) {
  if (length <= 0) return []
  if (length <= count) return Array.from({ length }, (_, index) => index)
  const step = (length - 1) / (count - 1)
  return Array.from({ length: count }, (_, index) => Math.round(index * step))
}

/** Điểm có giá trị lớn nhất; nhiều điểm bằng nhau lấy điểm sớm nhất. */
export function peakIndex(values: readonly number[]) {
  let best = -1
  values.forEach((value, index) => {
    if (best === -1 || value > (values[best] ?? 0)) best = index
  })
  return best
}

// ---------------------------------------------------------------------------
// Nhãn/màu trạng thái: Record buộc khai báo đủ mọi giá trị enum sau codegen.

const voucherTones: Record<VoucherStatus, SellerTone> = {
  SapDienRa: "amber",
  DangDienRa: "green",
  HetLuot: "neutral",
  DaKetThuc: "neutral",
}

export const VOUCHER_STATUSES = Object.keys(voucherTones) as VoucherStatus[]

export function voucherStatusTone(status: VoucherStatus) {
  return voucherTones[status]
}

/** Chỉ voucher sắp diễn ra hoặc đang diễn ra mới kết thúc được. */
export function canEndVoucher(status: VoucherStatus) {
  return status === "SapDienRa" || status === "DangDienRa"
}

const orderTones: Record<ShopOrderStatus, SellerTone> = {
  ChoXacNhan: "amber",
  DangChuanBi: "amber",
  DangGiao: "green",
  DaGiao: "green",
  DaNhan: "green",
  DaHuy: "red",
  DangHoanHang: "amber",
  DaHoanTien: "neutral",
}

export function orderStatusTone(status: ShopOrderStatus) {
  return orderTones[status]
}

const transactionTones: Record<WalletTransactionStatus, SellerTone> = {
  DangXuLy: "amber",
  ThanhCong: "green",
  ThatBai: "red",
}

export function transactionStatusTone(status: WalletTransactionStatus) {
  return transactionTones[status]
}

// ---------------------------------------------------------------------------
// Việc cần làm: liên kết tới danh sách đơn/hoàn hàng đã lọc sẵn.

export type TodoKey = Exclude<keyof TodoCounts, "asOf">

export function todoLink(
  key: TodoKey
): { pathname: string; query?: Record<string, string> } | undefined {
  switch (key) {
    case "pendingConfirmation":
      return { pathname: "/orders", query: { status: "ChoXacNhan" } }
    case "preparing":
      return { pathname: "/orders", query: { status: "DangChuanBi" } }
    case "pendingReturns":
      return { pathname: "/returns" }
    default:
      return undefined
  }
}

/** Gộp `?store=` vào href đã có query để không mất cửa hàng đang chọn. */
export function withStore(
  href: { pathname: string; query?: Record<string, string> },
  storeId?: string
) {
  const query = { ...href.query, ...(storeId ? { store: storeId } : {}) }
  return Object.keys(query).length
    ? { pathname: href.pathname, query }
    : { pathname: href.pathname }
}

// ---------------------------------------------------------------------------
// Xuất Excel.

export function exportFileName(
  storeId: string,
  selection: PeriodSelection,
  now: Date = new Date()
) {
  const range =
    selection.key === "custom" && selection.from && selection.to
      ? `${selection.from}_${selection.to}`
      : selection.key
  return `bao-cao-cua-hang-${storeId}-${range}-${vietnamToday(now)}.xlsx`
}

/** Backend trả 501 khi chưa hỗ trợ xuất file. */
export function isNotImplemented(error: unknown) {
  return getSellerErrorInfo(error).status === 501
}

// ---------------------------------------------------------------------------
// Form voucher (R-21: không sửa sau khi tạo; mỗi người mua dùng một lượt).

export type VoucherField =
  | "name"
  | "code"
  | "discountType"
  | "discountValue"
  | "maxDiscount"
  | "minOrderValue"
  | "usageLimit"
  | "startsAt"
  | "endsAt"

export type FormErrorCode =
  | "required"
  | "invalid"
  | "codeFormat"
  | "percentRange"
  | "maxDiscountRequired"
  | "endBeforeStart"
  | "tooLong"
  | "tooMany"
  | "urlFormat"

export interface VoucherFormState {
  name: string
  code: string
  discountType: VoucherDiscountType
  discountValue: string
  maxDiscount: string
  minOrderValue: string
  usageLimit: string
  /** Giá trị ô datetime-local (YYYY-MM-DDTHH:mm), hiểu theo giờ Việt Nam. */
  startsAt: string
  endsAt: string
}

const LOCAL_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/

/** Thời điểm theo giờ Việt Nam cho ô datetime-local. */
export function toLocalDateTime(date: Date) {
  return new Date(date.getTime() + 7 * 3600_000).toISOString().slice(0, 16)
}

/** Ô datetime-local (giờ Việt Nam) → ISO 8601 có offset. */
export function localDateTimeToIso(value: string) {
  return LOCAL_DATETIME.test(value) ? `${value}:00${VN_OFFSET}` : undefined
}

export function emptyVoucherForm(now: Date = new Date()): VoucherFormState {
  const start = new Date(Math.ceil(now.getTime() / 3600_000) * 3600_000)
  const end = new Date(start.getTime() + 7 * 24 * 3600_000)
  return {
    name: "",
    code: "",
    discountType: "SoTien",
    discountValue: "",
    maxDiscount: "",
    minOrderValue: "0",
    usageLimit: "100",
    startsAt: toLocalDateTime(start),
    endsAt: toLocalDateTime(end),
  }
}

/** Bỏ dấu chấm/phẩy/khoảng trắng phân tách hàng nghìn khi nhập tiền. */
export function normalizeAmount(value: string) {
  return value.replace(/[\s.,_]/g, "")
}

function normalizeVoucherCode(value: string) {
  return value.trim().toUpperCase()
}

function firstIssueField(path: readonly PropertyKey[]) {
  const field = path[0]
  return typeof field === "string" ? field : undefined
}

/**
 * Chuyển form sang payload tạo voucher. Quy tắc giao diện (bắt buộc, phần
 * trăm 1–100, trần giảm, thứ tự thời gian) kiểm trước; phần còn lại dựa vào
 * schema `StoreVouchersCreateBody` sinh từ TypeSpec.
 */
export function buildVoucherInput(form: VoucherFormState): {
  data?: VoucherInput
  errors: Partial<Record<VoucherField, FormErrorCode>>
} {
  const errors: Partial<Record<VoucherField, FormErrorCode>> = {}
  const name = form.name.trim()
  const code = normalizeVoucherCode(form.code)
  const discountValue = normalizeAmount(form.discountValue)
  const maxDiscount = normalizeAmount(form.maxDiscount)
  const minOrderValue = normalizeAmount(form.minOrderValue) || "0"
  const usageLimit = Number(form.usageLimit.trim())
  const startsAt = localDateTimeToIso(form.startsAt)
  const endsAt = localDateTimeToIso(form.endsAt)
  const isPercent = form.discountType === "PhanTram"

  if (!name) errors.name = "required"
  else if (name.length > shop.storeVouchersCreateBodyNameMax)
    errors.name = "tooLong"
  if (!code) errors.code = "required"
  else if (!shop.storeVouchersCreateBodyCodeRegExp.test(code))
    errors.code = "codeFormat"
  if (!discountValue) errors.discountValue = "required"
  else if (
    isPercent &&
    /^\d+$/.test(discountValue) &&
    (Number(discountValue) < 1 || Number(discountValue) > 100)
  )
    errors.discountValue = "percentRange"
  if (isPercent && !maxDiscount) errors.maxDiscount = "maxDiscountRequired"
  if (!form.usageLimit.trim()) errors.usageLimit = "required"
  else if (!Number.isInteger(usageLimit)) errors.usageLimit = "invalid"
  if (!startsAt) errors.startsAt = form.startsAt ? "invalid" : "required"
  if (!endsAt) errors.endsAt = form.endsAt ? "invalid" : "required"
  else if (startsAt && new Date(endsAt) <= new Date(startsAt))
    errors.endsAt = "endBeforeStart"

  const payload = {
    name,
    code,
    discountType: form.discountType,
    discountValue,
    maxDiscount: isPercent ? maxDiscount || null : null,
    minOrderValue,
    usageLimit,
    startsAt: startsAt ?? "",
    endsAt: endsAt ?? "",
  }
  const parsed = shop.StoreVouchersCreateBody.safeParse(payload)
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = firstIssueField(issue.path) as VoucherField | undefined
      if (field && !errors[field]) errors[field] = "invalid"
    }
  }
  if (Object.keys(errors).length > 0 || !parsed.success) return { errors }
  return { data: payload, errors }
}

// ---------------------------------------------------------------------------
// Form video ngắn (video, ảnh bìa tùy chọn, tối đa 6 sản phẩm của cửa hàng).

export const MAX_VIDEO_PRODUCTS = shop.sellerShortVideosCreateBodyProductIdsMax

export type VideoField =
  | "title"
  | "caption"
  | "videoUrl"
  | "coverImageUrl"
  | "productIds"

export interface VideoFormState {
  title: string
  caption: string
  videoUrl: string
  coverImageUrl: string
  productIds: string[]
}

export function emptyVideoForm(): VideoFormState {
  return {
    title: "",
    caption: "",
    videoUrl: "",
    coverImageUrl: "",
    productIds: [],
  }
}

export function videoFormFrom(video: ShortVideo): VideoFormState {
  return {
    title: video.title,
    caption: video.caption ?? "",
    videoUrl: video.videoUrl,
    coverImageUrl: video.coverImageUrl,
    productIds: video.products.map((product) => product.productId),
  }
}

/**
 * Payload tạo/sửa video; sửa gửi đủ trường (productIds thay toàn bộ danh sách).
 * Ảnh bìa để trống gửi null: API lấy khung hình từ video Cloudinary của hệ thống.
 */
export function buildVideoInput(form: VideoFormState): {
  data?: ShortVideoInput
  errors: Partial<Record<VideoField, FormErrorCode>>
} {
  const errors: Partial<Record<VideoField, FormErrorCode>> = {}
  const title = form.title.trim()
  const caption = form.caption.trim()
  const videoUrl = form.videoUrl.trim()
  const coverImageUrl = form.coverImageUrl.trim()
  const productIds = [...new Set(form.productIds)]

  if (!title) errors.title = "required"
  else if (title.length > shop.sellerShortVideosCreateBodyTitleOneMax)
    errors.title = "tooLong"
  if (caption.length > shop.sellerShortVideosCreateBodyCaptionOneMax)
    errors.caption = "tooLong"
  if (!videoUrl) errors.videoUrl = "required"
  else if (!shop.sellerShortVideosCreateBodyVideoUrlOneRegExp.test(videoUrl))
    errors.videoUrl = "urlFormat"
  if (
    coverImageUrl &&
    !shop.sellerShortVideosCreateBodyCoverImageUrlOneRegExp.test(coverImageUrl)
  )
    errors.coverImageUrl = "urlFormat"
  if (productIds.length > MAX_VIDEO_PRODUCTS) errors.productIds = "tooMany"

  const payload: ShortVideoInput = {
    title,
    caption: caption || null,
    videoUrl,
    coverImageUrl: coverImageUrl || null,
    productIds,
  }
  const parsed = shop.SellerShortVideosCreateBody.safeParse(payload)
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = firstIssueField(issue.path) as VideoField | undefined
      if (field && !errors[field]) errors[field] = "invalid"
    }
  }
  if (Object.keys(errors).length > 0 || !parsed.success) return { errors }
  return { data: payload, errors }
}

/** URL xem trước được: https tuyệt đối hoặc đường dẫn tương đối của site. */
export function isPreviewableUrl(value: string) {
  return shop.sellerShortVideosCreateBodyCoverImageUrlOneRegExp.test(
    value.trim()
  )
}

// ---------------------------------------------------------------------------
// Phân trang cursor: ngăn xếp cursor đã đi qua để quay lại trang trước.

export function pushCursor(stack: readonly string[], cursor: string | null) {
  return cursor ? [...stack, cursor] : [...stack]
}

export function popCursor(stack: readonly string[]) {
  return stack.slice(0, -1)
}

export function currentCursor(stack: readonly string[]) {
  return stack.at(-1)
}
