import { describe, expect, it } from "vitest"
import { categoryTree } from "@/components/shop/category-tree"

const items = [
  { categoryId: "1", parentId: null, name: "Phòng khách" },
  { categoryId: "2", parentId: null, name: "Phòng ngủ" },
  { categoryId: "11", parentId: "1", name: "Sofa" },
  { categoryId: "12", parentId: "1", name: "Bàn trà" },
  { categoryId: "21", parentId: "2", name: "Giường" },
]

describe("cây danh mục phòng → loại", () => {
  const tree = categoryTree(items)

  it("tách phòng và loại sản phẩm của từng phòng", () => {
    expect(tree.roots.map((item) => item.name)).toEqual([
      "Phòng khách",
      "Phòng ngủ",
    ])
    expect(tree.childrenOf("1").map((item) => item.name)).toEqual([
      "Sofa",
      "Bàn trà",
    ])
    expect(tree.childrenOf("21")).toEqual([])
  })

  it("đọc slug đang lọc thành ô phòng và ô loại", () => {
    const room = tree.slugOf("1")
    const sofa = tree.slugOf("11")
    expect(room).not.toBe("")
    expect(sofa).not.toBe(room)
    expect(tree.selection(room)).toEqual({ room, type: "" })
    expect(tree.selection(sofa)).toEqual({ room, type: sofa })
    expect(tree.selection("")).toEqual({ room: "", type: "" })
    expect(tree.selection("khong-co")).toEqual({ room: "", type: "" })
    expect(tree.slugOf("999")).toBe("")
  })

  it("liệt kê loại theo slug phòng; slug lạ thì rỗng", () => {
    const bedroom = tree.slugOf("2")
    expect(tree.typesOfRoom(bedroom).map((item) => item.name)).toEqual([
      "Giường",
    ])
    expect(tree.typesOfRoom("")).toEqual([])
  })
})
