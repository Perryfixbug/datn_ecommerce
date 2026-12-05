// Dữ liệu và helper thuần cho form rút tiền Ví Anhà, dùng chung storefront và kênh người bán.

/** Ngân hàng nhận tiền rút hiển thị trong form; API lưu nguyên tên đã chọn. */
export const WALLET_BANKS = [
  "Vietcombank",
  "VietinBank",
  "BIDV",
  "Agribank",
  "Techcombank",
  "MB Bank",
  "ACB",
  "VPBank",
  "TPBank",
  "Sacombank",
  "HDBank",
  "VIB",
  "SHB",
  "OCB",
  "MSB",
  "SeABank",
  "Eximbank",
  "LPBank",
  "Nam A Bank",
  "NCB",
] as const

export const MIN_WALLET_WITHDRAWAL = 10_000
export const MIN_WALLET_TOP_UP = 10_000
export const MAX_WALLET_TOP_UP = 50_000_000

/** Chỉ giữ chữ số từ ô nhập số tiền/số tài khoản (bỏ dấu chấm, khoảng trắng…). */
export function digitsOnly(value: string) {
  return value.replace(/\D/g, "")
}

/** Số tiền VND từ ô nhập: chuỗi số không có số 0 đầu, rỗng khi không có chữ số. */
export function amountValue(value: string) {
  const digits = digitsOnly(value).replace(/^0+/, "")
  return digits.slice(0, 15)
}

/** Hiển thị số tiền đang nhập theo kiểu 1.000.000. */
export function amountDisplay(value: string) {
  const digits = amountValue(value)
  return digits ? Number(digits).toLocaleString("vi-VN") : ""
}

/** Tên chủ tài khoản hợp lệ theo hợp đồng: chữ cái (gồm tiếng Việt) và khoảng trắng. */
export function validAccountName(value: string) {
  return /^[A-Za-zÀ-ỹ ]{2,100}$/.test(value.trim())
}

export function validAccountNumber(value: string) {
  return /^[0-9]{6,19}$/.test(value)
}

export function validPin(value: string) {
  return /^[0-9]{6}$/.test(value)
}
