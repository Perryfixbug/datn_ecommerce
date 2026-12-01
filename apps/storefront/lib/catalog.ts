import "server-only"

import { loadFailureOf, type LoadFailure } from "@/components/shop/shop-helpers"

/** Thời gian chờ cho dữ liệu công khai khi render ở server. */
const SERVER_TIMEOUT_MS = 8000

export type CatalogResult<T> =
  | { status: "ready"; data: T }
  | { status: LoadFailure }

/**
 * Gọi hàm fetch được sinh từ `@shared/api-client/shop` ở Server Component.
 * Client Axios dùng BACKEND_URL khi chạy ở server; dữ liệu catalog công khai
 * nên không gửi cookie. Lỗi được phân loại để trang hiển thị trạng thái phù
 * hợp thay vì ném ra error boundary.
 */
export async function loadCatalog<T>(
  request: (options: { timeout: number }) => Promise<T>
): Promise<CatalogResult<T>> {
  try {
    return {
      status: "ready",
      data: await request({ timeout: SERVER_TIMEOUT_MS }),
    }
  } catch (error) {
    return { status: loadFailureOf(error) }
  }
}
