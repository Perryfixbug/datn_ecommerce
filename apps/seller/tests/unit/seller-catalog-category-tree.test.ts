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
} from "@/components/seller-catalog/category-tree"

const category = (
  categoryId: string,
  name: string,
  parentId: string | null = null,
  productCount = 0
): SellerCatalogCategory => ({ categoryId, name, parentId, productCount })

const items = [
  category("1", "Phòng khách", null, 2),
  category("2", "Ghế", "1", 14),
  category("3", "Phòng ngủ", null, 16),
  category("4", "Mồ côi", "99", 1),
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
    expect(branchProductCount(tree[0]!)).toBe(16)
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
        replaceProducts: true,
        productIds: ["5", "5", "6"],
      })
    ).toEqual({ name: "Ghế thư giãn", parentId: null, productIds: ["5", "6"] })
  })

  it("chỉ gửi productIds khi người bán chọn thay danh sách", () => {
    const values = categoryToFormValues(items[1]!)
    expect(values).toEqual({
      name: "Ghế",
      parentId: "1",
      replaceProducts: false,
      productIds: [],
    })
    expect(toCategoryUpdate(values)).toEqual({ name: "Ghế", parentId: "1" })
    expect(
      toCategoryUpdate({ ...values, replaceProducts: true, productIds: ["7"] })
    ).toEqual({ name: "Ghế", parentId: "1", productIds: ["7"] })
  })
})
