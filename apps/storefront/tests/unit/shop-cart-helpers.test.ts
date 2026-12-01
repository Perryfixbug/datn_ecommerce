import { describe, expect, it } from "vitest"

import {
  cartSelectionSummary,
  checkoutCartSource,
  groupSelection,
  isSelectable,
  lineStatusInfo,
  pruneSelection,
  toggleIds,
  type ShopCart,
  type ShopCartLine,
} from "@/components/shop/shop-cart-helpers"

function line(
  itemId: string,
  overrides: Partial<ShopCartLine> = {}
): ShopCartLine {
  return {
    itemId,
    productId: `p${itemId}`,
    productCode: `SP${itemId}`,
    variantId: `v${itemId}`,
    name: `Sản phẩm ${itemId}`,
    variantName: "Mặc định",
    imageUrl: null,
    quantity: 1,
    price: "100000",
    basePrice: "100000",
    lineTotal: "100000",
    stock: 10,
    status: "ConHang",
    addedAt: "2026-11-29T00:00:00.000Z",
    ...overrides,
  }
}

const cart: ShopCart = {
  itemCount: 4,
  totalQuantity: 6,
  groups: [
    {
      storeId: "1",
      storeCode: "CH1",
      storeName: "Nhà Gỗ",
      items: [
        line("11", { quantity: 2, price: "90000", lineTotal: "180000" }),
        line("12", { status: "HetHang", stock: 0 }),
      ],
    },
    {
      storeId: "2",
      storeCode: "CH2",
      storeName: "Vân Home",
      items: [
        line("21", { quantity: 3, lineTotal: "300000" }),
        line("22", { status: "KhongDuTon", stock: 1, quantity: 2 }),
      ],
    },
  ],
}

describe("giỏ hàng", () => {
  it("chỉ cho chọn dòng còn hàng", () => {
    expect(isSelectable(line("1"))).toBe(true)
    expect(isSelectable(line("1", { status: "KhongDuTon" }))).toBe(false)
    expect(isSelectable(line("1", { status: "HetHang" }))).toBe(false)
    expect(isSelectable(line("1", { status: "NgungBan" }))).toBe(false)
    expect(lineStatusInfo("KhongDuTon").tone).toBe("warning")
  })

  it("thêm/bớt id được chọn không trùng lặp", () => {
    expect(toggleIds(["1"], ["1", "2"], true)).toEqual(["1", "2"])
    expect(toggleIds(["1", "2", "3"], ["2"], false)).toEqual(["1", "3"])
  })

  it("bỏ lựa chọn của dòng đã xóa hoặc không còn chọn được", () => {
    expect(pruneSelection(["11", "12", "99", "21"], cart)).toEqual(["11", "21"])
    expect(pruneSelection(["x"], undefined)).toEqual(["x"])
  })

  it("trạng thái chọn của cửa hàng chỉ tính dòng còn hàng", () => {
    const group = cart.groups[0]!
    expect(groupSelection(group, [])).toBe("none")
    expect(groupSelection(group, ["11"])).toBe("all")
    expect(groupSelection(cart.groups[1]!, ["21"])).toBe("all")
  })

  it("tính tiền hàng theo lineTotal sau giá sỉ của dòng đã chọn", () => {
    const summary = cartSelectionSummary(cart, ["11", "12", "21", "22"])
    expect(summary.count).toBe(2)
    expect(summary.quantity).toBe(5)
    expect(summary.subtotal).toBe(480000n)
    expect(checkoutCartSource(summary.lines)).toEqual({
      kind: "cart",
      cartItemIds: ["11", "21"],
    })
    expect(cartSelectionSummary(undefined, ["11"]).count).toBe(0)
  })
})
