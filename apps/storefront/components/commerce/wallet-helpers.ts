import { formatMoney } from "./commerce-helpers"
import type { WalletTransactionType } from "./commerce-types"

// Helper thuần cho trang Ví Anhà của người mua.

const DATE = /^\d{4}-\d{2}-\d{2}$/

const WALLET_TYPES = {
  Nap: true,
  Rut: true,
  ThanhToan: true,
  HoanTien: true,
} as const satisfies Record<WalletTransactionType, true>

export const WALLET_TYPE_FILTERS = Object.keys(
  WALLET_TYPES
) as WalletTransactionType[]

export type WalletFilter = {
  type: WalletTransactionType | ""
  from: string
  to: string
}

/**
 * Bộ lọc giao dịch → query của GET /wallet/transactions. Bỏ ngày sai định
 * dạng; khi từ ngày sau đến ngày thì đổi chỗ để khoảng luôn hợp lệ.
 */
export function walletParams(filter: WalletFilter, limit = 20) {
  let from = DATE.test(filter.from) ? filter.from : undefined
  let to = DATE.test(filter.to) ? filter.to : undefined
  if (from && to && from > to) [from, to] = [to, from]
  return {
    limit,
    ...(filter.type ? { type: filter.type } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  }
}

/** Số tiền có dấu: dương là ghi có, âm là ghi nợ. */
export function signedMoney(amount: string) {
  const negative = amount.startsWith("-")
  const value = negative ? amount.slice(1) : amount
  const tone =
    value === "0"
      ? "neutral"
      : negative
        ? ("debit" as const)
        : ("credit" as const)
  const text = formatMoney(value)
  return {
    tone: tone as "neutral" | "debit" | "credit",
    text: tone === "neutral" ? text : `${negative ? "−" : "+"}${text}`,
  }
}

/** Return URL VNPay của phiên nạp ví: vnp_TxnRef là mã giao dịch tiền tố NAP. */
export function isTopUpReturn(params: Readonly<Record<string, string>>) {
  return (params.vnp_TxnRef ?? "").startsWith("NAP")
}
