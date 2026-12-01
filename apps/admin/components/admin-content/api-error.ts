// Đọc lỗi HTTP do transport axios ném ra mà không phụ thuộc trực tiếp vào axios.
// Backend trả thân lỗi dạng `{ error: { code, message, details? } }`.

type ApiFieldError = { field: string; message: string }

export type ApiErrorInfo = {
  status: number | null
  code: string | null
  message: string | null
  fields: ApiFieldError[]
}

export type ApiErrorKind =
  | "notFound"
  | "forbidden"
  | "conflict"
  | "validation"
  | "network"
  | "unknown"

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function readString(value: unknown) {
  return typeof value === "string" && value.trim() ? value : null
}

export function readApiError(error: unknown): ApiErrorInfo {
  const info: ApiErrorInfo = {
    status: null,
    code: null,
    message: null,
    fields: [],
  }
  if (!isRecord(error)) return info
  const response = error.response
  if (!isRecord(response)) return info
  info.status = typeof response.status === "number" ? response.status : null
  const body = isRecord(response.data) ? response.data.error : undefined
  if (!isRecord(body)) return info
  info.code = readString(body.code)
  info.message = readString(body.message)
  if (Array.isArray(body.details)) {
    for (const detail of body.details) {
      if (!isRecord(detail)) continue
      const field = readString(detail.field)
      const message = readString(detail.message)
      if (field && message) info.fields.push({ field, message })
    }
  }
  return info
}

export function apiErrorKind(info: ApiErrorInfo): ApiErrorKind {
  if (info.status === null) return "network"
  if (info.status === 404) return "notFound"
  if (info.status === 403) return "forbidden"
  if (info.status === 409) return "conflict"
  if (info.status === 400 || info.status === 422) return "validation"
  return "unknown"
}

// Chuẩn hóa tên field từ backend (ví dụ `body.name`, `/name`) về tên field form.
export function normalizeFieldName(field: string) {
  const parts = field.split(/[./[\]]+/).filter(Boolean)
  return parts.at(-1) ?? field
}
