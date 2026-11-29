import { describe, expect, it } from "vitest"

import {
  filtersToQuery,
  parseCatalogFilters,
  productSource,
  storeProductParams,
  storeSearchParams,
} from "@/components/shop/shop-search-params"

describe("bộ lọc tìm kiếm", () => {
  it("đọc bộ lọc hợp lệ và mặc định chỉ hiện sản phẩm còn hàng", () => {
    expect(
      parseCatalogFilters({
        q: "  ghế  ",
        categoryId: "12",
        provinceCode: "01",
        minPrice: "100000",
        maxPrice: "500000",
        sort: "priceAsc",
      })
    ).toEqual({
      q: "ghế",
      tab: "products",
      categoryId: "12",
      provinceCode: "01",
      minPrice: "100000",
      maxPrice: "500000",
      stock: "ConHang",
      sort: "priceAsc",
    })
  })

  it("bỏ giá trị sai định dạng thay vì gửi lên API", () => {
    const filters = parseCatalogFilters({
      categoryId: "0",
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
      categoryId: undefined,
      provinceCode: undefined,
      minPrice: undefined,
      maxPrice: undefined,
      stock: "ConHang",
      sort: undefined,
    })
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

  it("gọi GET /search khi có từ khóa, GET /products khi duyệt danh mục", () => {
    const search = productSource(
      parseCatalogFilters({ q: "sofa", stock: "TatCa", sort: "relevance" }),
      30
    )
    expect(search).toEqual({
      kind: "search",
      params: { q: "sofa", limit: 30, stockStatus: "TatCa", sort: "relevance" },
    })
    const browse = productSource(
      parseCatalogFilters({ categoryId: "3", sort: "relevance" }),
      8
    )
    expect(browse).toEqual({
      kind: "products",
      params: { limit: 8, categoryId: "3" },
    })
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

  it("lọc sản phẩm gian hàng theo danh mục shop hợp lệ", () => {
    expect(
      storeProductParams({ category: "7", sort: "priceDesc" }, 30)
    ).toEqual({ limit: 30, shopCategoryId: "7", sort: "priceDesc" })
    expect(
      storeProductParams({ category: "abc", sort: "relevance" }, 30)
    ).toEqual({ limit: 30 })
  })
})
