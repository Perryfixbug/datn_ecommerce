import type {
  AccountsListAdminAccountsQueryResult,
  StoresGetAdminStoreQueryResult,
  StoresListAdminStoresQueryResult,
  storesListAdminStores,
} from "@shared/api-client/admin"

// Kiểu dữ liệu suy ra từ client được sinh, không viết lại hợp đồng bằng tay.
export type StoreSummary = StoresListAdminStoresQueryResult["items"][number]
export type StoreDetail = StoresGetAdminStoreQueryResult
export type StoreInfoChange = NonNullable<StoreDetail["infoChange"]>

export type InfoChangeField = "name" | "phone" | "address"

/**
 * Các trường đổi trong yêu cầu (bỏ trường null = không đổi), kèm giá trị hiện
 * tại và đề nghị; địa chỉ ghép "chi tiết, xã, tỉnh".
 */
export function infoChangeRows(change: StoreInfoChange) {
  const address = (value: {
    address: string | null
    ward: string | null
    province: string | null
  }) => [value.address, value.ward, value.province].filter(Boolean).join(", ")
  const rows: { field: InfoChangeField; current: string; requested: string }[] =
    []
  if (change.requested.name !== null)
    rows.push({
      field: "name",
      current: change.current.name,
      requested: change.requested.name,
    })
  if (change.requested.phone !== null)
    rows.push({
      field: "phone",
      current: change.current.phone,
      requested: change.requested.phone,
    })
  if (change.requested.address !== null)
    rows.push({
      field: "address",
      current: address(change.current),
      requested: address(change.requested),
    })
  return rows
}
export type StoreListParams = NonNullable<
  Parameters<typeof storesListAdminStores>[0]
>
export type AccountSummary =
  AccountsListAdminAccountsQueryResult["items"][number]
export type AccountRole = AccountSummary["role"]
export type AccountStatus = AccountSummary["status"]

export type BadgeTone = "green" | "amber" | "red" | "gray"

// ---------- Lỗi API ----------

export type ApiErrorKind =
  | "notFound"
  | "forbidden"
  | "conflict"
  | "invalid"
  | "unknown"

/** Phân loại lỗi trả về từ transport (AxiosError) theo mã HTTP. */
export function getApiErrorKind(error: unknown): ApiErrorKind {
  const status =
    typeof error === "object" && error !== null && "response" in error
      ? (error as { response?: { status?: unknown } }).response?.status
      : undefined
  if (status === 404) return "notFound"
  if (status === 403) return "forbidden"
  if (status === 409) return "conflict"
  if (status === 400 || status === 422) return "invalid"
  return "unknown"
}

// ---------- Gian hàng ----------

export const STORE_TABS = [
  "all",
  "pending",
  "changes",
  "active",
  "paused",
  "locked",
] as const
export type StoreTab = (typeof STORE_TABS)[number]

/** Bộ lọc API tương ứng với từng tab trạng thái của danh sách gian hàng. */
export const STORE_TAB_QUERY: Record<StoreTab, StoreListParams> = {
  all: {},
  pending: { verificationStatus: "ChoDuyet" },
  // Tab yêu cầu đổi thông tin dùng API riêng (listStoreInfoChanges).
  changes: {},
  active: { status: "HoatDong", verificationStatus: "DaXacMinh" },
  paused: { status: "TamDong" },
  locked: { status: "BiKhoa" },
}

export function parseStoreTab(value: unknown): StoreTab {
  return STORE_TABS.find((tab) => tab === value) ?? "all"
}

export type StoreBadge =
  | "pending"
  | "rejected"
  | "notSubmitted"
  | "active"
  | "paused"
  | "locked"

/** Trạng thái hiển thị gộp từ trạng thái hoạt động và trạng thái xác minh. */
export function getStoreBadge(
  store: Pick<StoreSummary, "status" | "verificationStatus">
): StoreBadge {
  if (store.status === "BiKhoa") return "locked"
  const verification: Record<
    StoreSummary["verificationStatus"],
    StoreBadge | null
  > = {
    ChoDuyet: "pending",
    TuChoi: "rejected",
    ChuaNop: "notSubmitted",
    DaXacMinh: null,
  }
  const fromVerification = verification[store.verificationStatus]
  if (fromVerification) return fromVerification
  const status: Record<StoreSummary["status"], StoreBadge> = {
    HoatDong: "active",
    TamDong: "paused",
    BiKhoa: "locked",
  }
  return status[store.status]
}

export const STORE_BADGE_TONE: Record<StoreBadge, BadgeTone> = {
  pending: "amber",
  rejected: "red",
  notSubmitted: "gray",
  active: "green",
  paused: "gray",
  locked: "red",
}

export type StoreAction = "approve" | "reject" | "lock" | "unlock"

/**
 * Thao tác hợp lệ theo điều kiện của backend: duyệt/từ chối khi hồ sơ chờ
 * duyệt; khóa khi đang hoạt động hoặc tạm đóng; mở khóa khi bị khóa và đã
 * xác minh.
 */
export function getStoreActions(
  store: Pick<StoreSummary, "status" | "verificationStatus">
): StoreAction[] {
  const actions: StoreAction[] = []
  if (store.verificationStatus === "ChoDuyet") actions.push("approve", "reject")
  if (store.status === "HoatDong" || store.status === "TamDong")
    actions.push("lock")
  if (store.status === "BiKhoa" && store.verificationStatus === "DaXacMinh")
    actions.push("unlock")
  return actions
}

/** Ghép lý do chọn sẵn và ghi chú thành nội dung gửi API. */
export function buildReason(preset: string, note: string) {
  const parts = [preset.trim(), note.trim()].filter(Boolean)
  return parts.join(". ")
}

// ---------- Tài khoản ----------

export const ACCOUNT_ROLE_PARAMS = ["buyer", "seller", "staff"] as const
export type AccountRoleParam = (typeof ACCOUNT_ROLE_PARAMS)[number]

export const ACCOUNT_ROLE_BY_PARAM: Record<AccountRoleParam, AccountRole> = {
  buyer: "NguoiMua",
  seller: "NguoiBan",
  staff: "NhanVien",
}

export function parseAccountRole(value: unknown): AccountRoleParam {
  return ACCOUNT_ROLE_PARAMS.find((role) => role === value) ?? "buyer"
}

export function parseAccountStatus(value: unknown): AccountStatus | undefined {
  const statuses: Record<AccountStatus, true> = { HoatDong: true, BiKhoa: true }
  return typeof value === "string" && Object.hasOwn(statuses, value)
    ? (value as AccountStatus)
    : undefined
}

export const ACCOUNT_STATUS_TONE: Record<AccountStatus, BadgeTone> = {
  HoatDong: "green",
  BiKhoa: "red",
}

/** Backend chỉ cho khóa/mở khóa người mua và người bán. */
export function canChangeAccountStatus(role: AccountRole) {
  const allowed: Record<AccountRole, boolean> = {
    NguoiMua: true,
    NguoiBan: true,
    NhanVien: false,
  }
  return allowed[role]
}

// ---------- Hiển thị ----------

/** Chuẩn hóa chuỗi tìm kiếm; trả undefined khi rỗng để bỏ tham số. */
export function normalizeSearch(value: unknown, max: number) {
  if (typeof value !== "string") return undefined
  const trimmed = value.trim().slice(0, max)
  return trimmed || undefined
}

/** Che phần lớn email, ví dụ `minhanh@gmail.com` → `m•••@gmail.com`. */
export function maskEmail(email: string) {
  const at = email.lastIndexOf("@")
  if (at <= 0) return email
  return `${email[0]}•••${email.slice(at)}`
}

/** Che số điện thoại, giữ 2 số đầu và 3 số cuối. */
export function maskPhone(phone: string) {
  const digits = phone.replace(/\s+/g, "")
  if (digits.length < 6) return phone
  return `${digits.slice(0, 2)}•• ••• ${digits.slice(-3)}`
}

export function getInitials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const letters =
    words.length > 1
      ? [words[0]?.[0], words.at(-1)?.[0]]
      : [words[0]?.[0], words[0]?.[1]]
  return letters.filter(Boolean).join("").toUpperCase()
}

/** Khoảng bản ghi đang hiển thị trên trang hiện tại (đánh số từ 1). */
export function getPageRange(
  pageIndex: number,
  pageSize: number,
  count: number
) {
  if (count === 0) return { from: 0, to: 0 }
  const from = pageIndex * pageSize + 1
  return { from, to: from + count - 1 }
}

const TIME_ZONE = "Asia/Ho_Chi_Minh"

export function formatDate(value: string | null | undefined, locale: string) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: TIME_ZONE,
  }).format(date)
}

export function formatDateTime(
  value: string | null | undefined,
  locale: string
) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: TIME_ZONE,
  }).format(date)
}

export function formatCount(value: number, locale: string) {
  return new Intl.NumberFormat(locale).format(value)
}
