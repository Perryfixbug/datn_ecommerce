import { describe, expect, it } from "vitest"

import {
  categoryQuery,
  filtersToQuery,
  pageItems,
  pageOf,
  parseCatalogFilters,
  productSource,
  SEARCH_PAGE_SIZE,
  storeProductParams,
  storeSearchParams,
} from "@/components/shop/shop-search-params"

describe("bộ lọc tìm kiếm", () => {
  it("đọc bộ lọc hợp lệ và mặc định chỉ hiện sản phẩm còn hàng", () => {
    expect(
      parseCatalogFilters({
        q: "  ghế  ",
        "danh-muc": "phong-khach.sofa-3-cho",
        provinceCode: "01",
        minPrice: "100000",
        maxPrice: "500000",
        sort: "priceAsc",
      })
    ).toEqual({
      q: "ghế",
      tab: "products",
      category: "phong-khach.sofa-3-cho",
      provinceCode: "01",
      minPrice: "100000",
      maxPrice: "500000",
      stock: "ConHang",
      sort: "priceAsc",
    })
  })

  it("bỏ giá trị sai định dạng thay vì gửi lên API", () => {
    const filters = parseCatalogFilters({
      "danh-muc": "Phong Khach",
      provinceCode: "1",
      minPrice: "-5",
      maxPrice: "1e5",
      stock: "Khac",
      sort: "popular",
      tab: "stores",
      q: ["a", "b"],
    })
    expect(filters).toEqual({
      q: "",
      tab: "products",
      category: undefined,
      provinceCode: undefined,
      minPrice: undefined,
      maxPrice: undefined,
      stock: "ConHang",
      sort: undefined,
    })
  })

  it("tìm kiếm 20 sản phẩm mỗi trang", () => {
    expect(SEARCH_PAGE_SIZE).toBe(20)
  })

  it("đọc số trang trên URL, giá trị sai về trang 1", () => {
    expect(pageOf("3")).toBe(3)
    expect(pageOf(" 12 ")).toBe(12)
    expect(pageOf("99999")).toBe(10000)
    for (const value of [undefined, "", "0", "-1", "1.5", "abc", ["2"]])
      expect(pageOf(value)).toBe(1)
  })

  it("thanh phân trang: ba trang đầu, dấu … và hai trang cuối", () => {
    expect(pageItems(1, 0)).toEqual([])
    expect(pageItems(1, 1)).toEqual([1])
    expect(pageItems(1, 3)).toEqual([1, 2, 3])
    expect(pageItems(1, 5)).toEqual([1, 2, 3, 4, 5])
    expect(pageItems(1, 6)).toEqual([1, 2, 3, 4, 5, 6])
    expect(pageItems(1, 10)).toEqual([1, 2, 3, "gap", 9, 10])
    expect(pageItems(10, 10)).toEqual([1, 2, 3, "gap", 9, 10])
    expect(pageItems(4, 10)).toEqual([1, 2, 3, 4, 5, "gap", 9, 10])
    expect(pageItems(6, 20)).toEqual([1, 2, 3, 4, 5, 6, 7, "gap", 19, 20])
    expect(pageItems(9, 20)).toEqual([1, 2, 3, "gap", 8, 9, 10, "gap", 19, 20])
    expect(pageItems(18, 20)).toEqual([1, 2, 3, "gap", 17, 18, 19, 20])
  })

  it("đổi chỗ khoảng giá ngược chiều và giới hạn độ dài từ khóa", () => {
    const filters = parseCatalogFilters({
      q: "x".repeat(250),
      minPrice: "900",
      maxPrice: "100",
    })
    expect(filters.minPrice).toBe("100")
    expect(filters.maxPrice).toBe("900")
    expect(filters.q).toHaveLength(200)
  })

  it("chỉ mở tab cửa hàng khi có từ khóa", () => {
    expect(parseCatalogFilters({ q: "gỗ", tab: "stores" }).tab).toBe("stores")
    expect(parseCatalogFilters({ tab: "stores" }).tab).toBe("products")
  })

  it("giữ bộ lọc hết hàng trên URL và bỏ giá trị mặc định", () => {
    const filters = parseCatalogFilters({ q: "bàn", stock: "HetHang" })
    expect(filtersToQuery(filters)).toEqual({ q: "bàn", stock: "HetHang" })
    expect(
      filtersToQuery(filters, { tab: "stores", stock: "ConHang" })
    ).toEqual({ q: "bàn", tab: "stores" })
    expect(filtersToQuery(parseCatalogFilters({}))).toEqual({})
  })

  it("lọc danh mục theo slug trên URL, không theo id", () => {
    const filters = parseCatalogFilters({ "danh-muc": "phong-khach.sofa" })
    expect(filtersToQuery(filters)).toEqual({ "danh-muc": "phong-khach.sofa" })
    expect(categoryQuery("phong-ngu")).toEqual({ "danh-muc": "phong-ngu" })
    expect(categoryQuery(undefined)).toEqual({})
    expect(categoryQuery("")).toEqual({})
    for (const bad of ["12", "a..b", ".a", "a-", "-a", "a b", "x".repeat(401)])
      expect(
        parseCatalogFilters({ "danh-muc": bad }).category,
        bad.slice(0, 10)
      ).toBe(bad === "12" ? "12" : undefined)
  })

  it("gọi GET /search khi có từ khóa, GET /products khi duyệt danh mục", () => {
    const search = productSource(
      parseCatalogFilters({ q: "sofa", stock: "TatCa", sort: "relevance" }),
      30
    )
    expect(search).toEqual({
      kind: "search",
      params: { q: "sofa", limit: 30, stockStatus: "TatCa", sort: "relevance" },
    })
    const categoryIds = new Map([["phong-khach", "3"]])
    const browse = productSource(
      parseCatalogFilters({ "danh-muc": "phong-khach", sort: "relevance" }),
      8,
      categoryIds
    )
    expect(browse).toEqual({
      kind: "products",
      params: { limit: 8, categoryId: "3" },
    })
    // Slug không còn khớp danh mục nào thì bỏ lọc.
    expect(
      productSource(
        parseCatalogFilters({ "danh-muc": "da-xoa" }),
        8,
        categoryIds
      )
    ).toEqual({ kind: "products", params: { limit: 8 } })
    expect(
      productSource(parseCatalogFilters({ "danh-muc": "phong-khach" }), 8)
    ).toEqual({ kind: "products", params: { limit: 8 } })
  })

  it("tìm cửa hàng cần từ khóa và chỉ lọc theo tỉnh/thành", () => {
    expect(storeSearchParams(parseCatalogFilters({}), 30)).toBeNull()
    expect(
      storeSearchParams(
        parseCatalogFilters({ q: "nhà gỗ", provinceCode: "48", minPrice: "1" }),
        30
      )
    ).toEqual({ q: "nhà gỗ", limit: 30, provinceCode: "48" })
  })

  it("lọc sản phẩm gian hàng theo slug danh mục shop", () => {
    const ids = new Map([
      ["ghe", "7"],
      ["ban", "x"],
    ])
    expect(
      storeProductParams({ "danh-muc": "ghe", sort: "priceDesc" }, 30, ids)
    ).toEqual({ limit: 30, shopCategoryId: "7", sort: "priceDesc" })
    // Slug lạ, id map sai định dạng và tham số id kiểu cũ đều bị bỏ.
    expect(
      storeProductParams({ "danh-muc": "tu", sort: "relevance" }, 30, ids)
    ).toEqual({ limit: 30 })
    expect(storeProductParams({ "danh-muc": "ban" }, 30, ids)).toEqual({
      limit: 30,
    })
    expect(storeProductParams({ category: "7" }, 30, ids)).toEqual({
      limit: 30,
    })
  })
})
