// Chuẩn hóa lỗi từ client Axios được sinh (`@shared/api-client/shop`) thành dữ
// liệu hiển thị cho form tài khoản. Không phụ thuộc axios để kiểm thử thuần.

type AccountApiErrorKind =
  | "notOpen"
  | "unauthorized"
  | "forbidden"
  | "network"
  | "server"
  | "request"

export interface AccountApiError {
  kind: AccountApiErrorKind
  status?: number
  /** Thông báo backend trả về trong `error.message` (nếu có). */
  message?: string
  /** Lỗi theo trường từ `error.details[].field`. */
  fields: Record<string, string>
}

interface ErrorDetailLike {
  field?: unknown
  message?: unknown
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function kindOf(status: number | undefined): AccountApiErrorKind {
  if (status === undefined || status === 0) return "network"
  if (status === 404) return "notOpen"
  if (status === 401) return "unauthorized"
  if (status === 403) return "forbidden"
  if (status >= 500) return "server"
  return "request"
}

export function readAccountApiError(error: unknown): AccountApiError {
  const response =
    isRecord(error) && isRecord(error.response) ? error.response : undefined
  const status =
    response && typeof response.status === "number"
      ? response.status
      : undefined
  const body =
    response && isRecord(response.data) && isRecord(response.data.error)
      ? response.data.error
      : undefined

  const fields: Record<string, string> = {}
  if (body && Array.isArray(body.details)) {
    for (const detail of body.details as ErrorDetailLike[]) {
      if (
        isRecord(detail) &&
        typeof detail.field === "string" &&
        typeof detail.message === "string" &&
        !(detail.field in fields)
      )
        fields[detail.field] = detail.message
    }
  }

  return {
    kind: kindOf(status),
    status,
    message:
      body && typeof body.message === "string" && body.message.trim()
        ? body.message
        : undefined,
    fields,
  }
}
