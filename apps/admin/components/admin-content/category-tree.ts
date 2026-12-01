// Logic thuần dựng cây danh mục toàn sàn từ danh sách phẳng của API.

export type CategoryRecord = {
  categoryId: string
  name: string
  parentId: string | null
}

export type CategoryNode<T extends CategoryRecord = CategoryRecord> = {
  category: T
  depth: number
  children: CategoryNode<T>[]
}

export type CategoryRow<T extends CategoryRecord = CategoryRecord> = {
  category: T
  depth: number
  childCount: number
}

function compareName(a: CategoryRecord, b: CategoryRecord, locale: string) {
  return a.name.localeCompare(b.name, locale, { sensitivity: "base" })
}

/**
 * Dựng cây theo `parentId`. Danh mục có cha không nằm trong danh sách được
 * coi là gốc để không bị mất khỏi giao diện; nút gặp lại (chu trình) bị bỏ qua.
 */
export function buildCategoryTree<T extends CategoryRecord>(
  items: readonly T[],
  locale = "vi"
): CategoryNode<T>[] {
  const ids = new Set(items.map((item) => item.categoryId))
  const byParent = new Map<string | null, T[]>()
  for (const item of items) {
    const key = item.parentId && ids.has(item.parentId) ? item.parentId : null
    const group = byParent.get(key) ?? []
    group.push(item)
    byParent.set(key, group)
  }
  const visited = new Set<string>()
  const build = (parentId: string | null, depth: number): CategoryNode<T>[] =>
    (byParent.get(parentId) ?? [])
      .slice()
      .sort((a, b) => compareName(a, b, locale))
      .filter((item) => {
        if (visited.has(item.categoryId)) return false
        visited.add(item.categoryId)
        return true
      })
      .map((category) => ({
        category,
        depth,
        children: build(category.categoryId, depth + 1),
      }))
  return build(null, 0)
}

/** Lọc cây theo từ khóa: giữ nút khớp tên và toàn bộ tổ tiên của nó. */
export function filterCategoryTree<T extends CategoryRecord>(
  nodes: readonly CategoryNode<T>[],
  query: string,
  locale = "vi"
): CategoryNode<T>[] {
  const keyword = query.trim().toLocaleLowerCase(locale)
  if (!keyword) return [...nodes]
  const result: CategoryNode<T>[] = []
  for (const node of nodes) {
    const children = filterCategoryTree(node.children, query, locale)
    const matches = node.category.name
      .toLocaleLowerCase(locale)
      .includes(keyword)
    if (matches || children.length)
      result.push({ ...node, children: matches ? node.children : children })
  }
  return result
}

/**
 * Trải phẳng cây để hiển thị. `collapsed` chứa id nút đang thu gọn; con của nút
 * thu gọn không xuất hiện.
 */
export function flattenCategoryTree<T extends CategoryRecord>(
  nodes: readonly CategoryNode<T>[],
  collapsed: ReadonlySet<string> = new Set()
): CategoryRow<T>[] {
  const rows: CategoryRow<T>[] = []
  const walk = (list: readonly CategoryNode<T>[]) => {
    for (const node of list) {
      rows.push({
        category: node.category,
        depth: node.depth,
        childCount: node.children.length,
      })
      if (!collapsed.has(node.category.categoryId)) walk(node.children)
    }
  }
  walk(nodes)
  return rows
}

/** Tập id của danh mục và mọi hậu duệ — không được chọn làm danh mục cha. */
export function collectDescendantIds(
  items: readonly CategoryRecord[],
  categoryId: string
): Set<string> {
  const result = new Set([categoryId])
  let changed = true
  while (changed) {
    changed = false
    for (const item of items) {
      if (
        item.parentId &&
        result.has(item.parentId) &&
        !result.has(item.categoryId)
      ) {
        result.add(item.categoryId)
        changed = true
      }
    }
  }
  return result
}

/** Đếm nhóm gốc và danh mục con để hiển thị dưới tiêu đề cây. */
export function summarizeCategoryTree(nodes: readonly CategoryNode[]) {
  let descendants = 0
  const count = (list: readonly CategoryNode[]) => {
    for (const node of list) {
      descendants += node.children.length
      count(node.children)
    }
  }
  count(nodes)
  return { roots: nodes.length, children: descendants }
}
