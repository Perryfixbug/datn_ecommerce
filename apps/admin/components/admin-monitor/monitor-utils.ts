// Helper thuần cho nhóm màn hình giám sát (khiếu nại, lịch sử xử lý, thống kê).
// Không phụ thuộc React để kiểm thử độc lập trong tests/unit.

export type CaseKind = "complaint" | "report" | "dispute"
export type CaseStatus = "ChoXuLy" | "DaXuLy"

// ----- Lỗi API -----

export type ApiFailure = "notOpen" | "forbidden" | "conflict" | "generic"

type ErrorLike = {
  response?: {
    status?: number
    data?: {
      error?: {
        code?: string
        message?: string
        details?: { field?: string; message?: string }[]
      }
    }
  }
}

/** Lấy mã HTTP từ lỗi transport (AxiosError); trả undefined nếu không có phản hồi. */
export function getErrorStatus(error: unknown): number | undefined {
  if (!error || typeof error !== "object") return undefined
  const status = (error as ErrorLike).response?.status
  return typeof status === "number" ? status : undefined
}

/** Phân loại lỗi để chọn thông điệp giao diện. */
export function classifyError(error: unknown): ApiFailure {
  const status = getErrorStatus(error)
  if (status === 404) return "notOpen"
  if (status === 403) return "forbidden"
  if (status === 409) return "conflict"
  return "generic"
}

/** Lỗi theo trường từ `error.details` của backend (400 VALIDATION_ERROR). */
export function getFieldErrors(error: unknown): Record<string, string> {
  if (!error || typeof error !== "object") return {}
  const details = (error as ErrorLike).response?.data?.error?.details ?? []
  const result: Record<string, string> = {}
  for (const detail of details) {
    if (detail.field && detail.message && !result[detail.field])
      result[detail.field] = detail.message
  }
  return result
}

// ----- Mã hồ sơ -----

/** Giải mã tham số route an toàn; giữ nguyên chuỗi nếu đã giải mã hoặc sai định dạng. */
export function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

export function caseKindOf(caseId: string): CaseKind | undefined {
  const prefix = caseId.split(":")[0]
  return prefix === "complaint" || prefix === "report" || prefix === "dispute"
    ? prefix
    : undefined
}

/** ID báo cáo cho API A-reports: bỏ tiền tố `report:`. */
export function reportIdOf(caseId: string): string {
  return caseId.startsWith("report:") ? caseId.slice("report:".length) : caseId
}

/** Đường dẫn chi tiết hồ sơ, mã hóa dấu `:` trong ID. */
export function caseHref(caseId: string): string {
  return `/cases/${encodeURIComponent(caseId)}`
}

/** Query key bắt đầu bằng các tiền tố này cần làm mới sau khi phân xử. */
const CASE_QUERY_PREFIXES = [
  "/api/v1/admin/cases",
  "/api/v1/admin/case-history",
]

export function isCaseQueryKey(queryKey: readonly unknown[]): boolean {
  const head = queryKey[0]
  return (
    typeof head === "string" &&
    CASE_QUERY_PREFIXES.some((prefix) => head.startsWith(prefix))
  )
}

// ----- Tab danh sách hồ sơ -----

export const CASE_TABS = [
  "open",
  "complaint",
  "report",
  "dispute",
  "closed",
] as const
export type CaseTab = (typeof CASE_TABS)[number]

export function parseCaseTab(value: string | null | undefined): CaseTab {
  return CASE_TABS.find((tab) => tab === value) ?? "open"
}

/** Ánh xạ tab giao diện sang tham số `kind`/`status` của A-cases. */
export function caseTabParams(tab: CaseTab): {
  kind?: CaseKind
  status: CaseStatus
} {
  switch (tab) {
    case "open":
      return { status: "ChoXuLy" }
    case "closed":
      return { status: "DaXuLy" }
    case "complaint":
    case "report":
    case "dispute":
      return { kind: tab, status: "ChoXuLy" }
  }
}

/** Đối tượng chính của hồ sơ theo thứ tự ưu tiên sản phẩm → đơn hàng → cửa hàng. */
export function caseSubject(record: {
  productId: string | null
  orderId: string | null
  storeId: string | null
}): { type: "product" | "order" | "store"; id: string } | undefined {
  if (record.productId) return { type: "product", id: record.productId }
  if (record.orderId) return { type: "order", id: record.orderId }
  if (record.storeId) return { type: "store", id: record.storeId }
  return undefined
}

// ----- Kết luận theo loại hồ sơ -----

export const CASE_OUTCOMES = {
  complaint: ["ChapNhan", "TuChoi"],
  report: ["ViPham", "KhongViPham"],
  dispute: ["NguoiMuaThang", "NguoiBanThang"],
} as const satisfies Record<CaseKind, readonly [string, string]>

export type CaseOutcome = (typeof CASE_OUTCOMES)[CaseKind][number]

const KNOWN_ACTIONS: readonly string[] = Object.values(CASE_OUTCOMES).flat()

/** Hành động lịch sử đã có nhãn dịch; giá trị khác hiển thị nguyên văn. */
export function isKnownAction(action: string): action is CaseOutcome {
  return KNOWN_ACTIONS.includes(action)
}

// ----- Bằng chứng -----

export type EvidenceItem = { kind: "link" | "text"; value: string }

/** Tách chuỗi bằng chứng thành từng mục; chỉ URL http(s) được hiển thị dạng liên kết. */
export function splitEvidence(evidence: string | null): EvidenceItem[] {
  if (!evidence) return []
  return evidence
    .split(/[\s,;]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((value) => ({
      kind: /^https?:\/\/\S+$/i.test(value) ? "link" : "text",
      value,
    }))
}

/** Chỉ trả về URL http(s) hợp lệ để hiển thị liên kết; giá trị khác bị bỏ qua. */
export function safeEvidenceUrl(value: string): string | undefined {
  const trimmed = value.trim()
  if (!/^https?:\/\//i.test(trimmed)) return undefined
  try {
    const url = new URL(trimmed)
    return url.protocol === "http:" || url.protocol === "https:"
      ? trimmed
      : undefined
  } catch {
    return undefined
  }
}

/** Thứ tự nhóm bên gửi bằng chứng trên trang phân xử. */
const EVIDENCE_SIDES = ["NguoiMua", "CuaHang", "NhanVien"] as const
export type EvidenceSide = (typeof EVIDENCE_SIDES)[number]

/**
 * Nhóm các lần gửi bằng chứng theo bên gửi (người mua → cửa hàng → nhân viên),
 * giữ thứ tự thời gian trong từng nhóm và bỏ nhóm rỗng.
 */
export function groupEvidenceBySide<
  T extends { submittedBy: EvidenceSide; submittedAt: string },
>(entries: readonly T[]): { side: EvidenceSide; entries: T[] }[] {
  return EVIDENCE_SIDES.map((side) => ({
    side,
    entries: entries
      .filter((entry) => entry.submittedBy === side)
      .sort(
        (a, b) =>
          new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime()
      ),
  })).filter((group) => group.entries.length > 0)
}

// ----- Phân trang con trỏ -----

export type CursorState = { stack: (string | undefined)[] }

export const initialCursorState: CursorState = { stack: [undefined] }

export type CursorAction =
  | { type: "next"; cursor: string }
  | { type: "prev" }
  | { type: "reset" }

/** Lưu chồng con trỏ để quay lại trang trước với API chỉ có nextCursor. */
export function cursorReducer(
  state: CursorState,
  action: CursorAction
): CursorState {
  switch (action.type) {
    case "next":
      return { stack: [...state.stack, action.cursor] }
    case "prev":
      return state.stack.length > 1
        ? { stack: state.stack.slice(0, -1) }
        : state
    case "reset":
      return initialCursorState
  }
}

export function currentCursor(state: CursorState): string | undefined {
  return state.stack.at(-1)
}

// ----- Kỳ thống kê -----

export const PERIOD_PRESETS = [
  "all",
  "last7Days",
  "last30Days",
  "custom",
] as const
export type PeriodPreset = (typeof PERIOD_PRESETS)[number]

export type PeriodSelection = {
  preset: PeriodPreset
  /** Ngày bắt đầu `YYYY-MM-DD` (giờ địa phương), chỉ dùng cho custom. */
  fromDate?: string
  /** Ngày kết thúc `YYYY-MM-DD` (bao gồm), chỉ dùng cho custom. */
  toDate?: string
}

export type PeriodParams = {
  period?: "last7Days"
  from?: string
  to?: string
}

const DAY_MS = 24 * 60 * 60 * 1000
// Lùi mốc cuối một phút để tránh lệch đồng hồ khiến `to` vượt thời điểm máy chủ.
const CLOCK_SKEW_MS = 60 * 1000

function parseLocalDate(value: string | undefined): Date | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined
  const [year, month, day] = value.split("-").map(Number) as [
    number,
    number,
    number,
  ]
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
    ? date
    : undefined
}

/**
 * Chuyển lựa chọn kỳ sang tham số A-037: không kết hợp period với from/to,
 * from/to luôn đi cùng nhau, to không vượt hiện tại. Trả `null` nếu khoảng
 * tùy chọn chưa hợp lệ để màn hình không gửi request sai.
 */
export function buildPeriodParams(
  selection: PeriodSelection,
  now: Date
): PeriodParams | undefined | null {
  if (selection.preset === "all") return undefined
  if (selection.preset === "last7Days") return { period: "last7Days" }
  const latest = new Date(now.getTime() - CLOCK_SKEW_MS)
  if (selection.preset === "last30Days")
    return {
      from: new Date(latest.getTime() - 30 * DAY_MS).toISOString(),
      to: latest.toISOString(),
    }
  const from = parseLocalDate(selection.fromDate)
  const toDay = parseLocalDate(selection.toDate)
  if (!from || !toDay) return null
  const endExclusive = new Date(
    toDay.getFullYear(),
    toDay.getMonth(),
    toDay.getDate() + 1
  )
  const to = endExclusive > latest ? latest : endExclusive
  if (from >= to) return null
  return { from: from.toISOString(), to: to.toISOString() }
}

// ----- Định dạng số -----

/** VND nguyên dạng chuỗi → chuỗi tiền tệ; giữ "—" nếu không phải số nguyên. */
export function formatVnd(value: string | null | undefined, locale: string) {
  if (value == null || !/^-?\d+$/.test(value)) return "—"
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(BigInt(value))
}

export function formatPercent(
  value: number | null | undefined,
  locale: string
): string {
  if (value == null || !Number.isFinite(value)) return "—"
  return new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: 1,
  }).format(value)
}

/** Tỷ lệ phần/tổng; null khi tổng bằng 0 để không chia cho 0. */
export function ratio(part: number, total: number): number | null {
  return total > 0 ? part / total : null
}

/** Chênh lệch giữa hai snapshot tăng trưởng đầu/cuối kỳ. */
export function growthDelta(
  points: { totalUsers: number; totalStores: number }[]
): { users: number; stores: number } | undefined {
  const first = points[0]
  const last = points.at(-1)
  if (!first || !last) return undefined
  return {
    users: last.totalUsers - first.totalUsers,
    stores: last.totalStores - first.totalStores,
  }
}

/** Tỷ lệ chiều cao cột (0–100) so với giá trị lớn nhất trong nhóm. */
export function barPercent(value: number, max: number): number {
  if (max <= 0 || value <= 0) return 0
  return Math.max(2, Math.round((value / max) * 100))
}
