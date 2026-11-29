import * as shop from "@shared/api-contract/shop"
import { z } from "zod"
import type {
  SellerCatalogCategory,
  SellerCatalogCategoryInput,
  SellerCatalogCategoryUpdate,
} from "./catalog-types"

// Cây danh mục cửa hàng tối đa hai cấp (quyết định R-02). Xóa danh mục cha sẽ
// xóa danh mục con và liên kết sản phẩm, sản phẩm vẫn được giữ.

export type CategoryNode = {
  category: SellerCatalogCategory
  children: SellerCatalogCategory[]
}

/** Nhóm danh sách phẳng thành cây; danh mục mồ côi được đưa lên cấp gốc. */
export function buildCategoryTree(
  items: SellerCatalogCategory[]
): CategoryNode[] {
  const ids = new Set(items.map((item) => item.categoryId))
  const children = new Map<string, SellerCatalogCategory[]>()
  const roots: SellerCatalogCategory[] = []
  for (const item of items) {
    if (
      item.parentId &&
      ids.has(item.parentId) &&
      item.parentId !== item.categoryId
    ) {
      const list = children.get(item.parentId) ?? []
      list.push(item)
      children.set(item.parentId, list)
    } else roots.push(item)
  }
  return roots.map((category) => ({
    category,
    children: children.get(category.categoryId) ?? [],
  }))
}

/** Số sản phẩm của nhánh: danh mục cha cộng thêm các danh mục con. */
export function branchProductCount(node: CategoryNode): number {
  return node.children.reduce(
    (sum, child) => sum + child.productCount,
    node.category.productCount
  )
}

function hasChildren(
  items: SellerCatalogCategory[],
  categoryId: string
): boolean {
  return items.some((item) => item.parentId === categoryId)
}

/**
 * Danh mục có thể làm cha: chỉ danh mục cấp gốc, khác chính nó. Danh mục đang có
 * con không được chuyển xuống cấp hai nên không có lựa chọn nào.
 */
export function parentOptions(
  items: SellerCatalogCategory[],
  editingId: string | null
): SellerCatalogCategory[] {
  if (editingId && hasChildren(items, editingId)) return []
  const ids = new Set(items.map((item) => item.categoryId))
  return items.filter(
    (item) =>
      item.categoryId !== editingId &&
      (!item.parentId || !ids.has(item.parentId))
  )
}

/** Đường dẫn hiển thị, ví dụ "Phòng khách › Ghế". */
export function categoryPath(
  items: SellerCatalogCategory[],
  categoryId: string
): string {
  const item = items.find((entry) => entry.categoryId === categoryId)
  if (!item) return ""
  const parent = item.parentId
    ? items.find((entry) => entry.categoryId === item.parentId)
    : undefined
  return parent ? `${parent.name} › ${item.name}` : item.name
}

export type CategoryErrorKey = "required" | "tooLong" | "productsMax"

const err = (key: CategoryErrorKey) => ({ message: key })

export const categoryFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, err("required"))
    .max(shop.catalogCategoriesCreateBodyNameMax, err("tooLong")),
  parentId: z.string(),
  replaceProducts: z.boolean(),
  productIds: z
    .array(z.string())
    .max(shop.catalogCategoriesCreateBodyProductIdsMax, err("productsMax")),
})
export type CategoryFormValues = z.input<typeof categoryFormSchema>

export const CATEGORY_NAME_MAX = shop.catalogCategoriesCreateBodyNameMax

export function emptyCategoryForm(parentId = ""): CategoryFormValues {
  return { name: "", parentId, replaceProducts: true, productIds: [] }
}

export function categoryToFormValues(
  category: SellerCatalogCategory
): CategoryFormValues {
  return {
    name: category.name,
    parentId: category.parentId ?? "",
    // API không trả danh sách sản phẩm của danh mục nên mặc định giữ nguyên liên kết.
    replaceProducts: false,
    productIds: [],
  }
}

export function toCategoryInput(
  values: CategoryFormValues
): SellerCatalogCategoryInput {
  return {
    name: values.name.trim(),
    parentId: values.parentId || null,
    productIds: [...new Set(values.productIds)],
  }
}

/** `productIds` thay thế toàn bộ liên kết nên chỉ gửi khi người bán chọn thay. */
export function toCategoryUpdate(
  values: CategoryFormValues
): SellerCatalogCategoryUpdate {
  return {
    name: values.name.trim(),
    parentId: values.parentId || null,
    ...(values.replaceProducts
      ? { productIds: [...new Set(values.productIds)] }
      : {}),
  }
}
