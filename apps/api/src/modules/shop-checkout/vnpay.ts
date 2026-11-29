import { createHmac, timingSafeEqual } from "node:crypto"

// Ký và kiểm tra tham số VNPay sandbox theo tài liệu thanh toán v2.1.0: sắp xếp khóa,
// mã hóa URL (khoảng trắng thành '+'), nối key=value bằng '&' rồi HMAC-SHA512.

export type VnpayConfig = {
  tmnCode: string
  hashSecret: string
  paymentUrl: string
  returnUrl: string
}

function encode(value: string) {
  return encodeURIComponent(value).replace(/%20/g, "+")
}

/** Chuỗi ký của các tham số vnp_* (không gồm vnp_SecureHash và vnp_SecureHashType). */
function vnpaySignData(params: Record<string, string>) {
  return Object.keys(params)
    .filter((key) => key !== "vnp_SecureHash" && key !== "vnp_SecureHashType")
    .map((key) => [encode(key), encode(params[key] ?? "")] as const)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join("&")
}

export function vnpaySign(params: Record<string, string>, hashSecret: string) {
  return createHmac("sha512", hashSecret)
    .update(Buffer.from(vnpaySignData(params), "utf8"))
    .digest("hex")
}

/** Kiểm tra chữ ký trên toàn bộ tham số vnp_* nhận được. */
export function vnpayVerify(
  params: Record<string, string>,
  hashSecret: string
) {
  const received = params.vnp_SecureHash
  if (!received || !/^[0-9a-fA-F]{128}$/.test(received)) return false
  const expected = Buffer.from(vnpaySign(params, hashSecret), "hex")
  return timingSafeEqual(expected, Buffer.from(received.toLowerCase(), "hex"))
}

/** Định dạng yyyyMMddHHmmss theo giờ Việt Nam (GMT+7) mà VNPay yêu cầu. */
export function vnpayDate(date: Date) {
  const local = new Date(date.getTime() + 7 * 3_600_000)
  return local.toISOString().replace(/[-:T]/g, "").slice(0, 14)
}

/** Lọc tham số vnp_* dạng chuỗi từ query; trả null nếu có tham số vnp_* không phải chuỗi. */
export function vnpayParams(query: Record<string, unknown>) {
  const params: Record<string, string> = {}
  for (const [key, value] of Object.entries(query)) {
    if (!key.startsWith("vnp_")) continue
    if (typeof value !== "string") return null
    params[key] = value
  }
  return params
}

export function buildVnpayUrl(
  config: VnpayConfig,
  input: {
    txnRef: string
    amount: bigint
    orderInfo: string
    ipAddress: string
    createdAt: Date
    expiresAt: Date
  }
) {
  const params: Record<string, string> = {
    vnp_Version: "2.1.0",
    vnp_Command: "pay",
    vnp_TmnCode: config.tmnCode,
    vnp_Amount: (input.amount * 100n).toString(),
    vnp_CurrCode: "VND",
    vnp_TxnRef: input.txnRef,
    vnp_OrderInfo: input.orderInfo,
    vnp_OrderType: "other",
    vnp_Locale: "vn",
    vnp_ReturnUrl: config.returnUrl,
    vnp_IpAddr: input.ipAddress,
    vnp_CreateDate: vnpayDate(input.createdAt),
    vnp_ExpireDate: vnpayDate(input.expiresAt),
  }
  const query = vnpaySignData(params)
  return `${config.paymentUrl}?${query}&vnp_SecureHash=${vnpaySign(params, config.hashSecret)}`
}
