// Cửa hàng người bán đang quản lý được lưu trong cookie phiên (không có
// Max-Age: hết khi đóng trình duyệt) thay cho `?store=` trên URL. Cookie chỉ là
// lựa chọn giao diện, không phải quyền: API vẫn kiểm tra cửa hàng thuộc người
// bán ở mọi lời gọi. Không đặt HttpOnly vì client ghi cookie khi đổi cửa hàng.

export const SELECTED_STORE_COOKIE = "anha-seller.store"

const STORE_ID_PATTERN = /^[1-9][0-9]{0,18}$/

/** ID cửa hàng hợp lệ (chuỗi thập phân dương) hoặc undefined. */
export function parseSelectedStoreId(value: string | null | undefined) {
  return typeof value === "string" && STORE_ID_PATTERN.test(value)
    ? value
    : undefined
}

/** Đọc cookie cửa hàng từ chuỗi `document.cookie`. */
export function readSelectedStoreCookie(cookieHeader: string) {
  for (const part of cookieHeader.split(";")) {
    const [name, ...rest] = part.trim().split("=")
    if (name === SELECTED_STORE_COOKIE)
      return parseSelectedStoreId(decodeURIComponent(rest.join("=")))
  }
  return undefined
}

/** Chuỗi Set-Cookie phía client; `undefined` xóa cookie. */
export function selectedStoreCookieString(storeId: string | undefined) {
  return storeId
    ? `${SELECTED_STORE_COOKIE}=${storeId}; Path=/; SameSite=Lax`
    : `${SELECTED_STORE_COOKIE}=; Path=/; SameSite=Lax; Max-Age=0`
}
