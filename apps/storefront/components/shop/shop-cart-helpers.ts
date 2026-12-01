import type { shopCartGetCart } from "@shared/api-client/shop"

import type { CheckoutSource } from "@/components/commerce/checkout-helpers"

// Helper thuần cho giỏ hàng theo hợp đồng `GET /cart` được sinh.

export type ShopCart = Awaited<ReturnType<typeof shopCartGetCart>>
export type ShopCartGroup = ShopCart["groups"][number]
export type ShopCartLine = ShopCartGroup["items"][number]
export type ShopCartLineStatus = ShopCartLine["status"]

/** Màu và khả năng chọn của từng trạng thái dòng giỏ; thêm trạng thái mới sẽ lỗi kiểu. */
const lineStatuses = {
  ConHang: { selectable: true, tone: "success" },
  KhongDuTon: { selectable: false, tone: "warning" },
  HetHang: { selectable: false, tone: "danger" },
  NgungBan: { selectable: false, tone: "danger" },
} as const satisfies Record<
  ShopCartLineStatus,
  { selectable: boolean; tone: "success" | "warning" | "danger" }
>

export function lineStatusInfo(status: ShopCartLineStatus) {
  return lineStatuses[status]
}

/** Chỉ dòng còn hàng mới được chọn để đặt hàng. */
export function isSelectable(line: ShopCartLine) {
  return lineStatuses[line.status].selectable
}

export function toggleIds(
  current: readonly string[],
  ids: readonly string[],
  checked: boolean
) {
  if (checked) return [...new Set([...current, ...ids])]
  const removed = new Set(ids)
  return current.filter((id) => !removed.has(id))
}

/** Bỏ khỏi lựa chọn các dòng đã xóa, đổi itemId hoặc không còn chọn được. */
export function pruneSelection(
  selected: readonly string[],
  cart: ShopCart | undefined
) {
  if (!cart) return [...selected]
  const valid = new Set(
    cart.groups.flatMap((group) =>
      group.items.filter(isSelectable).map((item) => item.itemId)
    )
  )
  return selected.filter((id) => valid.has(id))
}

export function groupSelection(
  group: ShopCartGroup,
  selected: readonly string[]
) {
  const selectable = group.items.filter(isSelectable)
  const chosen = selectable.filter((item) =>
    selected.includes(item.itemId)
  ).length
  if (!chosen) return "none" as const
  return chosen === selectable.length ? ("all" as const) : ("some" as const)
}

/** Tổng tiền hàng của các dòng đã chọn, dùng lineTotal sau giá sỉ từ backend. */
export function cartSelectionSummary(
  cart: ShopCart | undefined,
  selected: readonly string[]
) {
  const lines: ShopCartLine[] = []
  let subtotal = 0n
  let quantity = 0
  for (const group of cart?.groups ?? [])
    for (const line of group.items) {
      if (!isSelectable(line) || !selected.includes(line.itemId)) continue
      lines.push(line)
      subtotal += BigInt(line.lineTotal)
      quantity += line.quantity
    }
  return { lines, count: lines.length, quantity, subtotal }
}

/** Nguồn báo giá cho trang đặt hàng: dòng giỏ đã chọn theo thứ tự trong giỏ. */
export function checkoutCartSource(
  lines: readonly ShopCartLine[]
): CheckoutSource {
  return { kind: "cart", cartItemIds: lines.map((line) => line.itemId) }
}
