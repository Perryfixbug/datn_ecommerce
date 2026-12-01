import { randomBytes } from "node:crypto"

// Chuyển đổi giá trị dùng chung giữa module đơn hàng, checkout và ví.

const MAX_ID = 0x7fffffffffffffffn
let sequence = 0

/**
 * ID bigint tăng theo thời gian trong cùng tiến trình để sự kiện tạo cùng mili giây
 * vẫn giữ thứ tự ghi; 20 bit thấp là bộ đếm cộng phần ngẫu nhiên.
 */
export function nextId() {
  sequence = (sequence + 1) & 0x3ff
  const random = BigInt(randomBytes(2).readUInt16BE() & 0x3ff)
  return (
    ((BigInt(Date.now()) << 20n) | (BigInt(sequence) << 10n) | random) &
      MAX_ID || 1n
  )
}

// Mã hiển thị chuyển sang common/public-code.ts; giữ re-export cho import hiện có.
export { displayCode } from "../../common/public-code.js"

/** Số tiền VND nguyên từ Decimal/chuỗi/số của Prisma. */
export function vnd(value: { toString(): string } | null | undefined): bigint {
  if (value === null || value === undefined) return 0n
  const text = value.toString()
  const [whole] = text.split(".")
  return BigInt(whole && whole !== "-" ? whole : "0")
}

export function money(value: bigint) {
  return value.toString()
}

/** Cột Timestamp(0) mất phần mili giây; làm tròn trước khi ghi để response khớp DB. */
export function toSecond(date: Date) {
  return new Date(Math.floor(date.getTime() / 1000) * 1000)
}

export function iso(date: Date | null | undefined) {
  return date ? date.toISOString() : null
}

/** Ngày thuần YYYY-MM-DD theo Asia/Ho_Chi_Minh của cột Date. */
export function dateOnly(date: Date | null | undefined) {
  return date ? date.toISOString().slice(0, 10) : null
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

/** Mốc bắt đầu ngày theo Asia/Ho_Chi_Minh (UTC+7, không có giờ mùa hè). */
export function vietnamDayStart(value: string) {
  const match = DATE_PATTERN.exec(value)
  if (!match) return null
  const date = new Date(`${value}T00:00:00+07:00`)
  if (
    Number.isNaN(date.getTime()) ||
    new Date(date.getTime() + 7 * 3_600_000).toISOString().slice(0, 10) !==
      value
  )
    return null
  return date
}

export function encodeCursor(parts: (string | number | bigint)[]) {
  return Buffer.from(parts.join("_")).toString("base64url")
}

export function decodeCursor(value: string, size: number) {
  const parts = Buffer.from(value, "base64url").toString("utf8").split("_")
  if (parts.length !== size || parts.some((part) => !/^[0-9]+$/.test(part)))
    return null
  return parts
}
