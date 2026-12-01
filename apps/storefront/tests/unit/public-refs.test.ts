import { describe, expect, it } from "vitest"

import {
  casePath,
  categorySlugIndex,
  categorySlugPath,
  codeRef,
  isLegacyId,
  orderPath,
  parseCodeRef,
  productPath,
  slugify,
  storePath,
} from "@shared/ui/lib/public-refs"

describe("slug và mã trên URL người mua", () => {
  it("chuyển tên tiếng Việt sang slug ASCII, kể cả Đ/đ", () => {
    expect(slugify("Đèn Đứng Phòng Khách")).toBe("den-dung-phong-khach")
    expect(slugify("  Ghế bành (Ôm) — 2 chỗ!  ")).toBe("ghe-banh-om-2-cho")
    expect(slugify("???")).toBe("")
    const long = slugify(`${"a".repeat(79)} bcd`)
    expect(long.length).toBeLessThanOrEqual(80)
    expect(long.endsWith("-")).toBe(false)
  })

  it("ghép slug với mã và chỉ dùng mã khi tên không còn ký tự hợp lệ", () => {
    expect(codeRef("Sofa Nhà Gỗ", "SP12AB")).toBe("sofa-nha-go-SP12AB")
    expect(codeRef("!!!", "SP12AB")).toBe("SP12AB")
    expect(productPath({ name: "Kệ sách 5 tầng", code: "SP9" })).toBe(
      "/products/ke-sach-5-tang-SP9"
    )
    expect(storePath({ name: "Đồ Gỗ Việt", code: "CH7" })).toBe(
      "/stores/do-go-viet-CH7"
    )
  })

  it("tách mã ở dấu gạch cuối dù slug có số và gạch nối", () => {
    expect(parseCodeRef("ke-sach-5-tang-2024-SP9X")).toBe("SP9X")
    expect(parseCodeRef("sp9x")).toBe("SP9X")
    expect(parseCodeRef("ghe-%C4%91on-SP1")).toBe("SP1")
    expect(parseCodeRef("ghe-don-")).toBeNull()
    expect(parseCodeRef("ghe-SP_1")).toBeNull()
    expect(parseCodeRef(`ghe-${"A".repeat(21)}`)).toBeNull()
    // Chuỗi mã hóa hỏng vẫn được xử lý như văn bản thường.
    expect(parseCodeRef("%E0%A4%A-SP1")).toBe("SP1")
  })

  it("nhận id số kiểu cũ để chuyển hướng", () => {
    expect(isLegacyId("123")).toBe(true)
    expect(isLegacyId("0")).toBe(false)
    expect(isLegacyId("12a")).toBe(false)
    expect(isLegacyId("1".repeat(20))).toBe(false)
  })

  it("dựng đường dẫn đơn và hồ sơ hỗ trợ theo mã", () => {
    expect(orderPath("DS123")).toBe("/orders/DS123")
    expect(casePath("DS123-2")).toBe("/support/DS123-2")
    expect(casePath("a/b")).toBe("/support/a%2Fb")
  })
})

describe("slug danh mục", () => {
  const items = [
    { categoryId: "1", parentId: null, name: "Phòng khách" },
    { categoryId: "2", parentId: "1", name: "Sofa" },
    { categoryId: "3", parentId: null, name: "Phòng ngủ" },
    { categoryId: "4", parentId: "3", name: "Sofa" },
    // Trùng slug với mục 2: giữ id đầu tiên khi tra ngược.
    { categoryId: "5", parentId: "1", name: "SOFA" },
    // Cha không tồn tại: coi như gốc.
    { categoryId: "6", parentId: "99", name: "Đèn" },
  ]

  it("nối slug theo đường dẫn tên từ gốc bằng dấu chấm", () => {
    expect(categorySlugPath(["Phòng khách", "Sofa"])).toBe("phong-khach.sofa")
    expect(categorySlugPath(["Phòng khách", "!!"])).toBe("phong-khach")
  })

  it("dựng chỉ mục slug ↔ id cho cây danh mục phẳng", () => {
    const { slugById, idBySlug } = categorySlugIndex(items)
    expect(slugById.get("2")).toBe("phong-khach.sofa")
    expect(slugById.get("4")).toBe("phong-ngu.sofa")
    expect(slugById.get("6")).toBe("den")
    expect(idBySlug.get("phong-khach.sofa")).toBe("2")
    expect(idBySlug.get("phong-ngu.sofa")).toBe("4")
    expect(idBySlug.get("phong-khach")).toBe("1")
  })

  it("không lặp vô hạn khi dữ liệu cha-con vòng", () => {
    const { slugById } = categorySlugIndex([
      { categoryId: "1", parentId: "2", name: "A" },
      { categoryId: "2", parentId: "1", name: "B" },
    ])
    expect(slugById.get("1")?.split(".")).toHaveLength(10)
  })
})
