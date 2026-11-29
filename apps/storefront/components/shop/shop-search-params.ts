import type {
  catalogSearchSearchProducts,
  catalogSearchSearchStores,
  publicProductsListProducts,
  publicStoresListStoreProducts,
} from "@shared/api-client/shop"
import * as shop from "@shared/api-contract/shop"

// Chuyển query string của trang tìm kiếm/gian hàng sang tham số API và ngược
// lại. Giá trị sai định dạng bị bỏ qua thay vì gửi lên để backend trả 400.

export type ProductListParams = NonNullable<
  Parameters<typeof publicProductsListProducts>[0]
>
export type ProductSearchParams = Parameters<
  typeof catalogSearchSearchProducts
>[0]
export type StoreSearchParams = Parameters<typeof catalogSearchSearchStores>[0]
export type StoreProductParams = NonNullable<
  Parameters<typeof publicStoresListStoreProducts>[1]
>

export const STOCK_FILTERS = ["ConHang", "HetHang", "TatCa"] as const
type StockFilter = (typeof STOCK_FILTERS)[number]

export const PRODUCT_SORTS = [
  "relevance",
  "newest",
  "priceAsc",
  "priceDesc",
] as const
type ProductSort = (typeof PRODUCT_SORTS)[number]

type SearchTab = "products" | "stores"

export type CatalogFilters = {
  q: string
  tab: SearchTab
  categoryId?: string
  provinceCode?: string
  minPrice?: string
  maxPrice?: string
  stock: StockFilter
  sort?: ProductSort
}

export type RawSearchParams = Record<string, string | string[] | undefined>

/** Trang chủ tải 8 sản phẩm mỗi lần; tìm kiếm mặc định 30 (R-23). */
export const HOME_PAGE_SIZE = 8
export const SEARCH_PAGE_SIZE =
  shop.catalogSearchSearchProductsQueryLimitDefault

function single(value: string | string[] | undefined) {
  return typeof value === "string" ? value.trim() : ""
}

function matching(value: string, pattern: RegExp) {
  return value && pattern.test(value) ? value : undefined
}

function oneOf<T extends string>(value: string, options: readonly T[]) {
  return (options as readonly string[]).includes(value)
    ? (value as T)
    : undefined
}

/** Đọc bộ lọc từ query string; khoảng giá ngược chiều được đổi chỗ. */
export function parseCatalogFilters(raw: RawSearchParams): CatalogFilters {
  const q = single(raw.q).slice(0, shop.catalogSearchSearchProductsQueryQMax)
  let minPrice = matching(
    single(raw.minPrice),
    shop.catalogSearchSearchProductsQueryMinPriceRegExp
  )
  let maxPrice = matching(
    single(raw.maxPrice),
    shop.catalogSearchSearchProductsQueryMaxPriceRegExp
  )
  if (minPrice && maxPrice && BigInt(minPrice) > BigInt(maxPrice))
    [minPrice, maxPrice] = [maxPrice, minPrice]
  return {
    q,
    tab: single(raw.tab) === "stores" && q ? "stores" : "products",
    categoryId: matching(
      single(raw.categoryId),
      shop.catalogSearchSearchProductsQueryCategoryIdRegExp
    ),
    provinceCode: matching(
      single(raw.provinceCode),
      shop.catalogSearchSearchProductsQueryProvinceCodeRegExp
    ),
    minPrice,
    maxPrice,
    stock: oneOf(single(raw.stock), STOCK_FILTERS) ?? "ConHang",
    sort: oneOf(single(raw.sort), PRODUCT_SORTS),
  }
}

/** Chỉ giữ giá trị khác mặc định để URL gọn và chia sẻ được. */
export function filtersToQuery(
  filters: CatalogFilters,
  patch: Partial<CatalogFilters> = {}
) {
  const next = { ...filters, ...patch }
  const query: Record<string, string> = {}
  if (next.q) query.q = next.q
  if (next.tab === "stores" && next.q) query.tab = "stores"
  if (next.categoryId) query.categoryId = next.categoryId
  if (next.provinceCode) query.provinceCode = next.provinceCode
  if (next.minPrice) query.minPrice = next.minPrice
  if (next.maxPrice) query.maxPrice = next.maxPrice
  if (next.stock !== "ConHang") query.stock = next.stock
  if (next.sort) query.sort = next.sort
  return query
}

/**
 * Nguồn danh sách sản phẩm: có từ khóa thì gọi `GET /search`, không có thì
 * duyệt `GET /products` với cùng bộ lọc. "relevance" chỉ có nghĩa khi tìm kiếm.
 */
export function productSource(filters: CatalogFilters, limit: number) {
  const common = {
    limit,
    ...(filters.categoryId && { categoryId: filters.categoryId }),
    ...(filters.provinceCode && { provinceCode: filters.provinceCode }),
    ...(filters.minPrice && { minPrice: filters.minPrice }),
    ...(filters.maxPrice && { maxPrice: filters.maxPrice }),
    ...(filters.stock !== "ConHang" && { stockStatus: filters.stock }),
  }
  if (filters.q)
    return {
      kind: "search" as const,
      params: {
        q: filters.q,
        ...common,
        ...(filters.sort && { sort: filters.sort }),
      } satisfies ProductSearchParams,
    }
  const sort = filters.sort === "relevance" ? undefined : filters.sort
  return {
    kind: "products" as const,
    params: { ...common, ...(sort && { sort }) } satisfies ProductListParams,
  }
}

/** Tham số tìm cửa hàng; null khi chưa có từ khóa (API bắt buộc `q`). */
export function storeSearchParams(
  filters: CatalogFilters,
  limit: number
): StoreSearchParams | null {
  if (!filters.q) return null
  return {
    q: filters.q,
    limit,
    ...(filters.provinceCode && { provinceCode: filters.provinceCode }),
  }
}

/** Tham số sản phẩm của gian hàng theo danh mục shop và sắp xếp. */
export function storeProductParams(
  raw: RawSearchParams,
  limit: number
): StoreProductParams {
  const category = single(raw.category)
  const sort = oneOf(single(raw.sort), PRODUCT_SORTS)
  return {
    limit,
    ...(category &&
      shop.publicStoresListStoreProductsQueryShopCategoryIdRegExp.test(
        category
      ) && { shopCategoryId: category }),
    ...(sort && sort !== "relevance" && { sort }),
  }
}
