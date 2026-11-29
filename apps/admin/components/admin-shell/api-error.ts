// Phân loại lỗi gọi API để màn hình hiển thị đúng thông điệp: endpoint chưa
// mở (404), không có quyền (403) hoặc lỗi chung.
export type ApiErrorKind = "notOpen" | "forbidden" | "generic"

function readStatus(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null) return undefined
  const response = (error as { response?: { status?: unknown } }).response
  return typeof response?.status === "number" ? response.status : undefined
}

export function getApiErrorKind(error: unknown): ApiErrorKind {
  const status = readStatus(error)
  if (status === 404) return "notOpen"
  if (status === 403) return "forbidden"
  return "generic"
}

/** Lấy thông điệp nghiệp vụ backend trả về (nếu có) để hiển thị cho người dùng. */
export function getApiErrorMessage(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined
  const data = (error as { response?: { data?: unknown } }).response?.data
  if (typeof data !== "object" || data === null) return undefined
  const message = (data as { message?: unknown }).message
  return typeof message === "string" && message.trim() ? message : undefined
}
