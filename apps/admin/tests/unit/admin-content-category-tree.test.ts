import { describe, expect, it } from "vitest"

import {
  buildCategoryTree,
  collectDescendantIds,
  filterCategoryTree,
  flattenCategoryTree,
  summarizeCategoryTree,
} from "@/components/admin-content/category-tree"

const items = [
  { categoryId: "1", name: "Phòng ngủ", parentId: null },
  { categoryId: "2", name: "Phòng khách", parentId: null },
  { categoryId: "3", name: "Sofa", parentId: "2" },
  { categoryId: "4", name: "Bàn trà", parentId: "2" },
  { categoryId: "5", name: "Sofa góc", parentId: "3" },
  { categoryId: "6", name: "Giường", parentId: "1" },
  { categoryId: "7", name: "Mồ côi", parentId: "999" },
]

describe("buildCategoryTree", () => {
  it("dựng cây theo parentId và sắp xếp theo tên", () => {
    const tree = buildCategoryTree(items)
    expect(tree.map((node) => node.category.name)).toEqual([
      "Mồ côi",
      "Phòng khách",
      "Phòng ngủ",
    ])
    const livingRoom = tree[1]!
    expect(livingRoom.children.map((node) => node.category.name)).toEqual([
      "Bàn trà",
      "Sofa",
    ])
    expect(livingRoom.children[1]!.children[0]!.depth).toBe(2)
  })

  it("không lặp vô hạn khi dữ liệu có chu trình", () => {
    const cyclic = [
      { categoryId: "a", name: "A", parentId: "b" },
      { categoryId: "b", name: "B", parentId: "a" },
    ]
    expect(buildCategoryTree(cyclic)).toEqual([])
  })
})

describe("filterCategoryTree", () => {
  it("giữ tổ tiên của nút khớp", () => {
    const result = filterCategoryTree(buildCategoryTree(items), "góc")
    expect(result).toHaveLength(1)
    expect(result[0]!.category.name).toBe("Phòng khách")
    expect(result[0]!.children.map((node) => node.category.name)).toEqual([
      "Sofa",
    ])
  })

  it("giữ toàn bộ con khi nút cha khớp, trả nguyên cây khi từ khóa rỗng", () => {
    const tree = buildCategoryTree(items)
    const result = filterCategoryTree(tree, "khách")
    expect(result[0]!.children).toHaveLength(2)
    expect(filterCategoryTree(tree, "  ")).toHaveLength(tree.length)
    expect(filterCategoryTree(tree, "không có")).toEqual([])
  })
})

describe("flattenCategoryTree", () => {
  it("trải phẳng và ẩn con của nút thu gọn", () => {
    const tree = buildCategoryTree(items)
    expect(flattenCategoryTree(tree)).toHaveLength(items.length)
    const rows = flattenCategoryTree(tree, new Set(["2"]))
    expect(rows.map((row) => row.category.categoryId)).toEqual([
      "7",
      "2",
      "1",
      "6",
    ])
    expect(rows[1]!.childCount).toBe(2)
  })
})

describe("collectDescendantIds", () => {
  it("gồm chính nó và mọi hậu duệ", () => {
    expect([...collectDescendantIds(items, "2")].sort()).toEqual([
      "2",
      "3",
      "4",
      "5",
    ])
    expect([...collectDescendantIds(items, "6")]).toEqual(["6"])
  })
})

describe("summarizeCategoryTree", () => {
  it("đếm nhóm gốc và danh mục con", () => {
    expect(summarizeCategoryTree(buildCategoryTree(items))).toEqual({
      roots: 3,
      children: 4,
    })
  })
})
