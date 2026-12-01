import { describe, expect, it } from "vitest"

import type { SellerCatalogCategory } from "@/components/seller-catalog/catalog-types"
import {
  branchProductCount,
  buildCategoryTree,
  categoryFormSchema,
  categoryPath,
  categoryToFormValues,
  emptyCategoryForm,
  parentOptions,
  toCategoryInput,
  toCategoryUpdate,
  toggleShopCategory,
} from "@/components/seller-catalog/category-tree"

const category = (
  categoryId: string,
  name: string,
  parentId: string | null = null,
  productIds: string[] = []
): SellerCatalogCategory => ({
  categoryId,
  name,
  parentId,
  productCount: productIds.length,
  productIds,
})

const items = [
  category("1", "Phòng khách", null, ["10", "11", "12"]),
  category("2", "Ghế", "1", ["11", "12"]),
  category("3", "Phòng ngủ", null, ["13"]),
  category("4", "Mồ côi", "99", ["14"]),
]

describe("cây danh mục hai cấp", () => {
  it("nhóm danh mục con và đưa danh mục mồ côi lên gốc", () => {
    const tree = buildCategoryTree(items)
    expect(tree.map((node) => node.category.categoryId)).toEqual([
      "1",
      "3",
      "4",
    ])
    expect(tree[0]!.children.map((child) => child.categoryId)).toEqual(["2"])
    // Sản phẩm của danh mục con đã thuộc danh mục cha nên không bị đếm hai lần.
    expect(branchProductCount(tree[0]!)).toBe(3)
  })

  it("chỉ cho chọn danh mục gốc khác chính nó làm cha", () => {
    expect(parentOptions(items, null).map((item) => item.categoryId)).toEqual([
      "1",
      "3",
      "4",
    ])
    expect(parentOptions(items, "3").map((item) => item.categoryId)).toEqual([
      "1",
      "4",
    ])
    // Danh mục đang có con không được chuyển xuống cấp hai.
    expect(parentOptions(items, "1")).toEqual([])
  })

  it("hiển thị đường dẫn danh mục", () => {
    expect(categoryPath(items, "2")).toBe("Phòng khách › Ghế")
    expect(categoryPath(items, "3")).toBe("Phòng ngủ")
    expect(categoryPath(items, "404")).toBe("")
  })
})

describe("form danh mục", () => {
  it("kiểm tra tên bắt buộc và độ dài", () => {
    expect(categoryFormSchema.safeParse(emptyCategoryForm()).success).toBe(
      false
    )
    expect(
      categoryFormSchema.safeParse({
        ...emptyCategoryForm(),
        name: "x".repeat(101),
      }).success
    ).toBe(false)
    expect(
      categoryFormSchema.safeParse({ ...emptyCategoryForm("1"), name: "Ghế" })
        .success
    ).toBe(true)
  })

  it("tạo request tạo mới với parentId null khi không chọn cha", () => {
    expect(
      toCategoryInput({
        name: " Ghế thư giãn ",
        parentId: "",
        productIds: ["5", "5", "6"],
      })
    ).toEqual({ name: "Ghế thư giãn", parentId: null, productIds: ["5", "6"] })
  })

  it("form sửa chọn sẵn sản phẩm hiện có và chỉ gửi productIds khi đổi lựa chọn", () => {
    const values = categoryToFormValues(items[1]!)
    expect(values).toEqual({
      name: "Ghế",
      parentId: "1",
      productIds: ["11", "12"],
    })
    expect(toCategoryUpdate(values, items[1]!)).toEqual({
      name: "Ghế",
      parentId: "1",
    })
    // Cùng tập sản phẩm theo thứ tự khác vẫn là không đổi.
    expect(
      toCategoryUpdate({ ...values, productIds: ["12", "11"] }, items[1]!)
    ).toEqual({ name: "Ghế", parentId: "1" })
    expect(
      toCategoryUpdate({ ...values, productIds: ["12", "7", "7"] }, items[1]!)
    ).toEqual({ name: "Ghế", parentId: "1", productIds: ["12", "7"] })
    expect(toCategoryUpdate({ ...values, productIds: [] }, items[1]!)).toEqual({
      name: "Ghế",
      parentId: "1",
      productIds: [],
    })
  })
})

describe("chọn danh mục shop cho sản phẩm", () => {
  it("chọn danh mục con thì chọn luôn danh mục cha", () => {
    expect(toggleShopCategory(items, [], "2")).toEqual(["2", "1"])
    expect(toggleShopCategory(items, ["1"], "2")).toEqual(["1", "2"])
    expect(toggleShopCategory(items, ["3"], "1")).toEqual(["3", "1"])
    // Danh mục mồ côi (cha không còn) chỉ chọn chính nó.
    expect(toggleShopCategory(items, [], "4")).toEqual(["4"])
  })

  it("bỏ danh mục cha thì bỏ luôn danh mục con; bỏ con giữ cha", () => {
    expect(toggleShopCategory(items, ["1", "2", "3"], "1")).toEqual(["3"])
    expect(toggleShopCategory(items, ["1", "2"], "2")).toEqual(["1"])
  })
})
