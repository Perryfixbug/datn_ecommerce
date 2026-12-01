import * as shop from "@shared/api-contract/shop"
import { z } from "zod"
import type {
  SellerCatalogCategory,
  SellerCatalogCategoryInput,
  SellerCatalogCategoryUpdate,
} from "./catalog-types"

// Cây danh mục cửa hàng tối đa hai cấp (quyết định R-02). Xóa danh mục cha sẽ
// xóa danh mục con và liên kết sản phẩm, sản phẩm vẫn được giữ. Sản phẩm của
// danh mục con luôn thuộc danh mục cha (API tự gắn/gỡ theo quy tắc này).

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

/**
 * Số sản phẩm khác nhau của nhánh. Sản phẩm của danh mục con cũng thuộc danh mục
 * cha nên không cộng dồn số đếm mà lấy hợp các ID sản phẩm.
 */
export function branchProductCount(node: CategoryNode): number {
  return new Set(
    [node.category, ...node.children].flatMap((item) => item.productIds)
  ).size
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
  productIds: z
    .array(z.string())
    .max(shop.catalogCategoriesCreateBodyProductIdsMax, err("productsMax")),
})
export type CategoryFormValues = z.input<typeof categoryFormSchema>

export const CATEGORY_NAME_MAX = shop.catalogCategoriesCreateBodyNameMax

export function emptyCategoryForm(parentId = ""): CategoryFormValues {
  return { name: "", parentId, productIds: [] }
}

/** Form sửa khởi tạo với đúng các sản phẩm đang gắn trực tiếp vào danh mục. */
export function categoryToFormValues(
  category: SellerCatalogCategory
): CategoryFormValues {
  return {
    name: category.name,
    parentId: category.parentId ?? "",
    productIds: [...category.productIds],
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

function sameIds(a: string[], b: string[]): boolean {
  const left = new Set(a)
  const right = new Set(b)
  return left.size === right.size && [...left].every((id) => right.has(id))
}

/**
 * `productIds` là danh sách đầy đủ thay thế liên kết hiện tại; chỉ gửi khi người
 * bán đổi lựa chọn để việc đổi tên không ghi lại liên kết sản phẩm.
 */
export function toCategoryUpdate(
  values: CategoryFormValues,
  current: SellerCatalogCategory
): SellerCatalogCategoryUpdate {
  const productIds = [...new Set(values.productIds)]
  return {
    name: values.name.trim(),
    parentId: values.parentId || null,
    ...(sameIds(productIds, current.productIds) ? {} : { productIds }),
  }
}

/**
 * Bật/tắt danh mục shop của sản phẩm theo đúng quy tắc API: chọn danh mục con thì
 * chọn luôn danh mục cha; bỏ danh mục cha thì bỏ luôn các danh mục con.
 */
export function toggleShopCategory(
  items: SellerCatalogCategory[],
  selected: string[],
  categoryId: string
): string[] {
  const next = new Set(selected)
  if (next.has(categoryId)) {
    next.delete(categoryId)
    for (const item of items)
      if (item.parentId === categoryId) next.delete(item.categoryId)
  } else {
    next.add(categoryId)
    const parentId = items.find(
      (item) => item.categoryId === categoryId
    )?.parentId
    if (parentId && items.some((item) => item.categoryId === parentId))
      next.add(parentId)
  }
  return [...next]
}
