import { ServiceUnavailableException } from "@nestjs/common"

/** GHN chưa cấu hình, lỗi, từ chối dữ liệu hoặc không khớp được địa chỉ. */
export function shippingUnavailable(
  message = "Chưa tính được phí vận chuyển, vui lòng thử lại sau"
) {
  return new ServiceUnavailableException({
    code: "SHIPPING_UNAVAILABLE",
    message,
  })
}

export function isShippingUnavailable(error: unknown) {
  if (!(error instanceof ServiceUnavailableException)) return false
  const body = error.getResponse()
  return (
    typeof body === "object" &&
    body !== null &&
    (body as { code?: unknown }).code === "SHIPPING_UNAVAILABLE"
  )
}
