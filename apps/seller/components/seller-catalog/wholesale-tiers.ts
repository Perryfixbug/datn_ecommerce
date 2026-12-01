import * as shop from "@shared/api-contract/shop"
import type { SellerProductsWholesaleTier } from "./catalog-types"

// Kiểm tra bậc giá sỉ của một biến thể trước khi gọi
// PUT .../wholesale-prices: khoảng số lượng không chồng nhau, chỉ bậc cuối được
// để trống "đến", giá sỉ phải thấp hơn giá lẻ hiện tại của biến thể.

export type WholesaleTierRow = {
  minQuantity: string
  maxQuantity: string
  unitPrice: string
}

type WholesaleErrorKey =
  | "required"
  | "quantityInvalid"
  | "maxBelowMin"
  | "overlap"
  | "openEndedNotLast"
  | "priceInvalid"
  | "wholesaleNotLower"
  | "tooMany"

const QUANTITY_MAX = shop.productsSetWholesalePricesBodyTiersItemMinQuantityMax

/** Bỏ dấu phân cách hàng nghìn người dùng hay gõ (4.290.000, 4 290 000). */
export function normalizePrice(input: string): string {
  return input.replace(/[.,\s_₫]/g, "")
}

export function parsePrice(input: string): string | null {
  const value = normalizePrice(input)
  return shop.productsAddVariantBodyPriceRegExp.test(value) ? value : null
}

export function parseQuantity(
  input: string,
  max = QUANTITY_MAX
): number | null {
  const value = input.trim()
  if (!/^\d+$/.test(value)) return null
  const quantity = Number(value)
  return quantity >= 1 && quantity <= max ? quantity : null
}

export function tiersToRows(
  tiers: SellerProductsWholesaleTier[]
): WholesaleTierRow[] {
  return tiers.map((tier) => ({
    minQuantity: String(tier.minQuantity),
    maxQuantity: tier.maxQuantity === undefined ? "" : String(tier.maxQuantity),
    unitPrice: tier.unitPrice,
  }))
}

export type WholesaleValidation =
  | { ok: true; tiers: SellerProductsWholesaleTier[] }
  | {
      ok: false
      /** Khóa dạng `${index}.${field}` hoặc `tiers` cho lỗi chung. */
      errors: Record<string, WholesaleErrorKey>
    }

export function validateWholesaleTiers(
  rows: WholesaleTierRow[],
  retailPrice: string
): WholesaleValidation {
  const errors: Record<string, WholesaleErrorKey> = {}
  if (rows.length > shop.productsSetWholesalePricesBodyTiersMax)
    return { ok: false, errors: { tiers: "tooMany" } }

  const parsed: { index: number; tier: SellerProductsWholesaleTier }[] = []
  rows.forEach((row, index) => {
    const min = parseQuantity(row.minQuantity)
    if (!row.minQuantity.trim()) errors[`${index}.minQuantity`] = "required"
    else if (min === null) errors[`${index}.minQuantity`] = "quantityInvalid"

    const hasMax = row.maxQuantity.trim() !== ""
    const max = hasMax ? parseQuantity(row.maxQuantity) : undefined
    if (max === null) errors[`${index}.maxQuantity`] = "quantityInvalid"
    else if (min !== null && max !== undefined && max < min)
      errors[`${index}.maxQuantity`] = "maxBelowMin"

    const price = parsePrice(row.unitPrice)
    if (!row.unitPrice.trim()) errors[`${index}.unitPrice`] = "required"
    else if (price === null) errors[`${index}.unitPrice`] = "priceInvalid"
    else if (BigInt(price) >= BigInt(retailPrice))
      errors[`${index}.unitPrice`] = "wholesaleNotLower"

    if (min !== null && max !== null && price !== null)
      parsed.push({
        index,
        tier: {
          minQuantity: min,
          ...(max === undefined ? {} : { maxQuantity: max }),
          unitPrice: price,
        },
      })
  })

  const sorted = [...parsed].sort(
    (a, b) => a.tier.minQuantity - b.tier.minQuantity
  )
  sorted.forEach((current, position) => {
    const next = sorted[position + 1]
    if (!next) return
    if (current.tier.maxQuantity === undefined)
      errors[`${current.index}.maxQuantity`] ??= "openEndedNotLast"
    else if (current.tier.maxQuantity >= next.tier.minQuantity)
      errors[`${next.index}.minQuantity`] ??= "overlap"
  })

  if (Object.keys(errors).length) return { ok: false, errors }
  return { ok: true, tiers: sorted.map((item) => item.tier) }
}
