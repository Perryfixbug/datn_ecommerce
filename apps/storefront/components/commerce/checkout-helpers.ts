import * as shop from "@shared/api-contract/shop"

import type { CommerceFailure } from "./commerce-helpers"
import type {
  CheckoutQuote,
  PaymentMethod,
  PreviewInput,
  QuoteGroup,
} from "./commerce-types"

// Helper thuần cho luồng đặt hàng: nguồn báo giá, khóa chống đặt trùng, ghi
// chú theo gian hàng, xung đột báo giá và tham số VNPay.

const ID = /^[1-9][0-9]{0,18}$/
const MAX_QUANTITY = 2147483647

export type CheckoutSource =
  | { kind: "cart"; cartItemIds: string[] }
  | {
      kind: "buyNow"
      productId: string
      variantId: string
      quantity: number
    }

/**
 * Kiểm tra nguồn báo giá đọc lại từ sessionStorage (dữ liệu có thể cũ hoặc bị
 * sửa tay): id dòng giỏ hợp lệ, bỏ trùng, tối đa 100; mua ngay cần id sản
 * phẩm/biến thể hợp lệ và số lượng trong biên. Trả null khi không hợp lệ.
 */
export function normalizeCheckoutSource(value: unknown): CheckoutSource | null {
  if (!value || typeof value !== "object") return null
  const raw = value as Record<string, unknown>
  if (raw.kind === "buyNow") {
    const { productId, variantId, quantity } = raw
    return typeof productId === "string" &&
      ID.test(productId) &&
      typeof variantId === "string" &&
      ID.test(variantId) &&
      Number.isInteger(quantity) &&
      (quantity as number) >= 1 &&
      (quantity as number) <= MAX_QUANTITY
      ? { kind: "buyNow", productId, variantId, quantity: quantity as number }
      : null
  }
  if (raw.kind !== "cart" || !Array.isArray(raw.cartItemIds)) return null
  const cartItemIds = [
    ...new Set(
      raw.cartItemIds.filter(
        (id): id is string => typeof id === "string" && ID.test(id)
      )
    ),
  ].slice(0, 100)
  return cartItemIds.length ? { kind: "cart", cartItemIds } : null
}

export function previewBody(
  source: CheckoutSource,
  addressId?: string
): PreviewInput {
  // Bỏ addressId khi chưa chọn địa chỉ: báo giá chỉ gồm tiền hàng và giảm giá.
  return source.kind === "cart"
    ? { cartItemIds: source.cartItemIds, ...(addressId ? { addressId } : {}) }
    : {
        buyNow: {
          productId: source.productId,
          variantId: source.variantId,
          quantity: source.quantity,
        },
        ...(addressId ? { addressId } : {}),
      }
}

/** Chọn lại phương thức: giữ lựa chọn cũ nếu báo giá mới vẫn cho phép. */
export function pickMethod(
  methods: readonly PaymentMethod[],
  current: PaymentMethod | undefined
) {
  return current && methods.includes(current) ? current : methods[0]
}

/** Ghi chú cho shop: chỉ gửi ghi chú không rỗng của gian hàng có trong báo giá. */
export function storeNotesPayload(
  notes: Readonly<Record<string, string>>,
  groups: readonly Pick<QuoteGroup, "storeId">[]
) {
  const max = shop.checkoutOrdersPlaceBodyStoreNotesItemNoteMax
  return groups.flatMap(({ storeId }) => {
    const note = notes[storeId]?.trim().slice(0, max)
    return note ? [{ storeId, note }] : []
  })
}

export type PlaceAttempt = { fingerprint: string; key: string }

/**
 * Khóa chống đặt trùng (R-21): giữ nguyên khóa khi người mua bấm lại với
 * cùng payload (ví dụ sau lỗi mạng), sinh khóa mới khi payload đổi.
 */
export function attemptKey(
  previous: PlaceAttempt | undefined,
  fingerprint: string,
  generate: () => string
): PlaceAttempt {
  return previous?.fingerprint === fingerprint
    ? previous
    : { fingerprint, key: generate() }
}

export function placeFingerprint(body: {
  checkoutId: string
  paymentMethod: PaymentMethod
  storeNotes?: readonly { storeId: string; note: string }[]
}) {
  return JSON.stringify([
    body.checkoutId,
    body.paymentMethod,
    body.storeNotes ?? [],
  ])
}

/** Khóa đạt ràng buộc header `Idempotency-Key` của hợp đồng. */
export function newIdempotencyKey(
  random: () => string = () => crypto.randomUUID()
) {
  const key = random().replace(/[^A-Za-z0-9_-]/g, "")
  return shop.CheckoutOrdersPlaceHeader.shape["Idempotency-Key"].safeParse(key)
    .success
    ? key
    : `${Date.now()}-${Math.random().toString(36).slice(2)}-key`
}

function isQuote(value: unknown): value is CheckoutQuote {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { checkoutId?: unknown }).checkoutId === "string" &&
    Array.isArray((value as { groups?: unknown }).groups) &&
    Array.isArray((value as { methods?: unknown }).methods)
  )
}

/** Báo giá mới trong body 409 QuoteConflict của POST /orders, nếu có. */
export function conflictQuote(failure: CommerceFailure) {
  if (failure.kind !== "conflict") return null
  const quote = failure.body?.quote
  return isQuote(quote) ? quote : null
}

/** 409 CHECKOUT_EXPIRED trên PATCH/POST báo giá: cần gọi lại preview. */
export function isExpired(failure: CommerceFailure) {
  return failure.kind === "conflict" && failure.code === "CHECKOUT_EXPIRED"
}

/** Số dòng sản phẩm của toàn báo giá. */
export function quoteLineCount(quote: Pick<CheckoutQuote, "groups">) {
  return quote.groups.reduce((count, group) => count + group.items.length, 0)
}

/** Miền sandbox VNPay: miền mới (vnpaytest.vn) và miền cũ còn dùng cho merchant cũ. */
const VNPAY_ORIGINS = new Set([
  "https://sandbox.vnpaytest.vn",
  "https://sandbox.vnpayment.vn",
])

/** Chỉ chuyển hướng tới VNPay sandbox (C-035). */
export function trustedPaymentUrl(value: string | null | undefined) {
  if (!value) return null
  try {
    const url = new URL(value)
    return VNPAY_ORIGINS.has(url.origin) ? url : null
  } catch {
    return null
  }
}

/** Giữ nguyên mọi tham số `vnp_*` của Return URL để backend kiểm tra chữ ký. */
export function vnpayParams(
  params: Readonly<Record<string, string | string[] | undefined>>
) {
  const result: Record<string, string> = {}
  for (const [key, value] of Object.entries(params)) {
    if (!key.startsWith("vnp_")) continue
    const text = Array.isArray(value) ? value[0] : value
    if (typeof text === "string") result[key] = text
  }
  return result
}
