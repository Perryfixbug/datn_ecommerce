import { categorySlugIndex } from "@shared/ui/lib/public-refs"

type CategoryItem = {
  categoryId: string
  parentId: string | null
  name: string
}

/**
 * Cây danh mục sàn hai cấp (phòng → loại sản phẩm) dựng từ danh sách phẳng của
 * `GET /categories`, kèm slug dùng trên URL tìm kiếm.
 */
export function categoryTree<T extends CategoryItem>(items: readonly T[]) {
  const { slugById, idBySlug } = categorySlugIndex(items)
  const byId = new Map(items.map((item) => [item.categoryId, item]))
  const roots = items.filter((item) => item.parentId == null)
  const childrenOf = (id: string) =>
    items.filter((item) => item.parentId === id)
  const slugOf = (id: string) => slugById.get(id) ?? ""

  /**
   * Tách slug đang lọc thành ô "Phòng" và ô "Loại sản phẩm": slug của phòng thì
   * chỉ có phòng; slug của loại thì kèm phòng cha. Slug lạ trả về rỗng.
   */
  function selection(slug: string) {
    const item = byId.get(idBySlug.get(slug) ?? "")
    if (!item) return { room: "", type: "" }
    const parent = item.parentId ? byId.get(item.parentId) : undefined
    return parent
      ? { room: slugOf(parent.categoryId), type: slug }
      : { room: slug, type: "" }
  }

  /** Các loại sản phẩm thuộc phòng có slug cho trước. */
  function typesOfRoom(roomSlug: string) {
    const id = idBySlug.get(roomSlug)
    return id ? childrenOf(id) : []
  }

  return { roots, childrenOf, slugOf, selection, typesOfRoom }
}
