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
 * Đọc nguồn báo giá từ URL: `?items=id1,id2` (dòng giỏ đã chọn) hoặc
 * `?buyNow=<productId>:<variantId>:<quantity>` (mua ngay). Ưu tiên mua ngay
 * khi hợp lệ; trả null khi không có nguồn hợp lệ.
 */
export function parseCheckoutSource(params: {
  items?: string | string[]
  buyNow?: string | string[]
}): CheckoutSource | null {
  const buyNow = typeof params.buyNow === "string" ? params.buyNow : ""
  const [productId = "", variantId = "", rawQuantity = ""] = buyNow.split(":")
  const quantity = /^[1-9][0-9]{0,9}$/.test(rawQuantity)
    ? Number(rawQuantity)
    : 0
  if (
    ID.test(productId) &&
    ID.test(variantId) &&
    quantity >= 1 &&
    quantity <= MAX_QUANTITY
  )
    return { kind: "buyNow", productId, variantId, quantity }
  const items = typeof params.items === "string" ? params.items : ""
  const cartItemIds = [
    ...new Set(items.split(",").filter((id) => ID.test(id))),
  ].slice(0, 100)
  return cartItemIds.length ? { kind: "cart", cartItemIds } : null
}

export function previewBody(
  source: CheckoutSource,
  addressId: string
): PreviewInput {
  return source.kind === "cart"
    ? { cartItemIds: source.cartItemIds, addressId }
    : {
        buyNow: {
          productId: source.productId,
          variantId: source.variantId,
          quantity: source.quantity,
        },
        addressId,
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

/** Phí giao 0 nghĩa là công thức phí giao chưa chốt (R-21). */
export function shippingPending(fee: string) {
  return fee === "0"
}

/** Số dòng sản phẩm của toàn báo giá. */
export function quoteLineCount(quote: Pick<CheckoutQuote, "groups">) {
  return quote.groups.reduce((count, group) => count + group.items.length, 0)
}

/** Chỉ chuyển hướng tới VNPay sandbox (C-035). */
export function trustedPaymentUrl(value: string | null | undefined) {
  if (!value) return null
  try {
    const url = new URL(value)
    return url.origin === "https://sandbox.vnpayment.vn" ? url : null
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
