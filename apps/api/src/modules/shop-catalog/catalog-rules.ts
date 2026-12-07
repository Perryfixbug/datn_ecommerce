import { BadRequestException } from "@nestjs/common"
import { createHash } from "node:crypto"
import type { Prisma } from "../../../generated/prisma/client.js"

// Điều kiện công khai R-17/R-23: gian hàng đã duyệt và đang hoạt động; sản phẩm
// đang hiển thị, chưa xóa, không bị khóa và không bị từ chối kiểm duyệt cũ.
export const publicStoreWhere = {
  trangThai: "HoatDong",
  trangThaiXacMinh: "DaXacMinh",
} satisfies Prisma.CuaHangWhereInput

export const publicProductWhere = {
  trangThai: "Hien",
  deletedAt: null,
  moderationStatus: { not: "TuChoi" },
  cuaHang: publicStoreWhere,
} satisfies Prisma.SanPhamWhereInput

export type VisibilityRow = {
  trangThai: string
  deletedAt: Date | null
  moderationStatus: string
  cuaHang: { trangThai: string; trangThaiXacMinh: string }
}

export function isPublicProduct(row: VisibilityRow) {
  return (
    row.trangThai === "Hien" &&
    row.deletedAt === null &&
    row.moderationStatus !== "TuChoi" &&
    row.cuaHang.trangThai === publicStoreWhere.trangThai &&
    row.cuaHang.trangThaiXacMinh === publicStoreWhere.trangThaiXacMinh
  )
}

export type WholesaleTier = {
  minQuantity: number
  maxQuantity?: number
  unitPrice: string
}

function isTier(value: unknown): value is WholesaleTier {
  if (typeof value !== "object" || value === null) return false
  const tier = value as Record<string, unknown>
  return (
    Number.isInteger(tier.minQuantity) &&
    (tier.maxQuantity === undefined || Number.isInteger(tier.maxQuantity)) &&
    typeof tier.unitPrice === "string" &&
    /^(0|[1-9][0-9]*)$/.test(tier.unitPrice)
  )
}

/** Đọc bậc giá sỉ lưu dạng JSON, bỏ phần tử hỏng và sắp theo minQuantity. */
export function wholesaleTiers(value: unknown): WholesaleTier[] {
  if (!Array.isArray(value)) return []
  return value
    .filter(isTier)
    .map((tier) => ({
      minQuantity: tier.minQuantity,
      ...(tier.maxQuantity === undefined
        ? {}
        : { maxQuantity: tier.maxQuantity }),
      unitPrice: tier.unitPrice,
    }))
    .sort((a, b) => a.minQuantity - b.minQuantity)
}

/** Bậc khớp khi minQuantity ≤ quantity ≤ maxQuantity; không khớp thì dùng giá lẻ (C-022). */
export function unitPriceFor(
  retailPrice: string,
  tiers: WholesaleTier[],
  quantity: number
) {
  const tier = tiers.find(
    (item) =>
      item.minQuantity <= quantity &&
      (item.maxQuantity === undefined || quantity <= item.maxQuantity)
  )
  return tier?.unitPrice ?? retailPrice
}

export function lineTotal(unitPrice: string, quantity: number) {
  return (BigInt(unitPrice) * BigInt(quantity)).toString()
}

/** Chuẩn hóa để so khớp không phân biệt hoa thường và dấu tiếng Việt. */
export function normalizeText(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/\s+/g, " ")
    .trim()
}

/**
 * Điểm liên quan: mọi từ khóa phải xuất hiện (bỏ dấu); khớp nguyên từ được cộng
 * thêm; trùng toàn bộ, bắt đầu bằng hoặc chứa cả cụm được ưu tiên. 0 = không khớp.
 */
export function relevanceScore(text: string, query: string) {
  const target = normalizeText(text)
  const phrase = normalizeText(query)
  const tokens = phrase.split(" ").filter(Boolean)
  if (!tokens.length || !tokens.every((token) => target.includes(token)))
    return 0
  const words = new Set(target.split(" "))
  let score = tokens.reduce((sum, token) => sum + (words.has(token) ? 2 : 1), 0)
  if (target === phrase) score += 100
  else if (target.startsWith(phrase)) score += 50
  else if (target.includes(phrase)) score += 20
  return score
}

export function roundRating(value: number | null | undefined) {
  return value === null || value === undefined
    ? null
    : Math.round(value * 10) / 10
}

/** Tỷ lệ phản hồi R-02 theo phần trăm, một chữ số thập phân; null khi mẫu số bằng 0. */
export function responseRate(answered: number, conversations: number) {
  return conversations === 0
    ? null
    : Math.round((answered * 1000) / conversations) / 10
}

export type Ranked = { id: bigint; key: bigint }
export type Direction = "asc" | "desc"

/** Thứ tự chính theo key, tiêu chí phụ ổn định là id giảm dần. */
function compareRanked(a: Ranked, b: Ranked, direction: Direction) {
  if (a.key !== b.key) {
    const ascending = a.key < b.key ? -1 : 1
    return direction === "asc" ? ascending : -ascending
  }
  return a.id === b.id ? 0 : a.id > b.id ? -1 : 1
}

function invalidCursor(): never {
  throw new BadRequestException({
    code: "INVALID_CURSOR",
    message: "Cursor không hợp lệ hoặc không khớp bộ lọc",
  })
}

/** Dấu vân tay của bộ lọc/sắp xếp; cursor chỉ dùng được với đúng bộ lọc sinh ra nó. */
export function fingerprint(scope: Record<string, unknown>) {
  const entries = Object.entries(scope)
    .filter(([, value]) => value !== undefined)
    .sort(([a], [b]) => a.localeCompare(b))
  return createHash("sha256")
    .update(JSON.stringify(entries))
    .digest("base64url")
    .slice(0, 16)
}

export function encodeCursor(print: string, item: Ranked) {
  return Buffer.from(
    JSON.stringify({ f: print, k: item.key.toString(), i: item.id.toString() })
  ).toString("base64url")
}

function decodeCursor(value: string, print: string): Ranked {
  try {
    const data = JSON.parse(
      Buffer.from(value, "base64url").toString("utf8")
    ) as { f?: unknown; k?: unknown; i?: unknown }
    if (
      data.f !== print ||
      typeof data.k !== "string" ||
      typeof data.i !== "string" ||
      !/^-?[0-9]{1,20}$/.test(data.k) ||
      !/^[1-9][0-9]{0,18}$/.test(data.i)
    )
      invalidCursor()
    return { key: BigInt(data.k), id: BigInt(data.i) }
  } catch (error) {
    if (error instanceof BadRequestException) throw error
    invalidCursor()
  }
}

/** Sắp xếp và cắt trang trên tập đã lọc; cursor trỏ vào phần tử cuối trang trước. */
export function paginate<T extends Ranked>(
  rows: T[],
  direction: Direction,
  print: string,
  limit: number,
  cursor?: string,
  /** Số bản ghi bỏ qua khi nhảy trang theo số; dùng khi không có cursor. */
  offset = 0
) {
  const sorted = [...rows].sort((a, b) => compareRanked(a, b, direction))
  const after = cursor ? decodeCursor(cursor, print) : undefined
  const found = after
    ? sorted.findIndex((row) => compareRanked(row, after, direction) > 0)
    : offset
  const start = found < 0 || found > sorted.length ? sorted.length : found
  const page = sorted.slice(start, start + limit)
  const last = page.at(-1)
  return {
    total: sorted.length,
    page,
    nextCursor:
      last && start + limit < sorted.length ? encodeCursor(print, last) : null,
  }
}
