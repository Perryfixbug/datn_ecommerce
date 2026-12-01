import type { z } from "zod"
import type { ShopCartGetCartResponse } from "../../../../../packages/api-contract/src/generated/shop.js"

export type Cart = z.infer<typeof ShopCartGetCartResponse>
export type CartLine = Cart["groups"][number]["items"][number]
export type CartLineStatus = CartLine["status"]

/** Tình trạng dòng giỏ tại thời điểm đọc (C-025); NgungBan ưu tiên trên tồn kho. */
export function lineStatus(
  sellable: boolean,
  stock: number,
  quantity: number
): CartLineStatus {
  if (!sellable) return "NgungBan"
  if (stock <= 0) return "HetHang"
  return stock < quantity ? "KhongDuTon" : "ConHang"
}

/**
 * Nhóm theo gian hàng: gian hàng có dòng thêm gần nhất đứng trước, dòng trong
 * nhóm mới nhất trước; trùng thời điểm thì itemId giảm dần để thứ tự ổn định.
 */
export function groupCart(
  lines: (CartLine & {
    storeId: string
    storeCode: string
    storeName: string
  })[]
): Cart {
  const newestFirst = [...lines].sort(
    (a, b) =>
      Date.parse(b.addedAt) - Date.parse(a.addedAt) ||
      (BigInt(b.itemId) > BigInt(a.itemId) ? 1 : -1)
  )
  const groups = new Map<string, Cart["groups"][number]>()
  for (const { storeId, storeCode, storeName, ...line } of newestFirst) {
    const group = groups.get(storeId) ?? {
      storeId,
      storeCode,
      storeName,
      items: [],
    }
    group.items.push(line)
    groups.set(storeId, group)
  }
  return {
    groups: [...groups.values()],
    itemCount: lines.length,
    totalQuantity: lines.reduce((sum, line) => sum + line.quantity, 0),
  }
}
