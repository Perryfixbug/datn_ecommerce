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

/**
 * Tham số URL lọc danh mục: slug đường dẫn tên từ gốc (`phong-khach.sofa`)
 * thay cho id nội bộ. Trang tra slug → id từ danh sách danh mục trước khi gọi
 * API; slug không còn khớp danh mục nào thì bỏ lọc.
 */
export const CATEGORY_PARAM = "danh-muc"
const CATEGORY_SLUG =
  /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9]+(?:-[a-z0-9]+)*)*$/
const CATEGORY_SLUG_MAX = 400

/** Map slug-path → id danh mục, dựng bằng `categorySlugIndex`. */
type CategoryIds = ReadonlyMap<string, string>

/** Query của liên kết lọc theo một danh mục (slug-path); rỗng thì không lọc. */
export function categoryQuery(
  slug: string | undefined
): Record<string, string> {
  return slug ? { [CATEGORY_PARAM]: slug } : {}
}

function categorySlug(value: string) {
  return value.length <= CATEGORY_SLUG_MAX
    ? matching(value, CATEGORY_SLUG)
    : undefined
}

export type CatalogFilters = {
  q: string
  tab: SearchTab
  /** Slug-path danh mục trên URL; id thật tra qua `CategoryIds`. */
  category?: string
  provinceCode?: string
  minPrice?: string
  maxPrice?: string
  stock: StockFilter
  /** Điểm đánh giá trung bình tối thiểu (1–5). */
  minRating?: number
  sort?: ProductSort
}

/** Mức sao của bộ lọc đánh giá, từ cao xuống thấp. */
export const RATING_FILTERS = [5, 4, 3, 2, 1] as const

export type RawSearchParams = Record<string, string | string[] | undefined>

/**
 * Trang chủ tải 8 sản phẩm mỗi lần. Tìm kiếm tải 36 (thay cho mặc định 30 của
 * API) để lưới 2, 3 hay 4 cột đều kín hàng, không lẻ ô ở cuối mỗi lần tải.
 */
export const HOME_PAGE_SIZE = 8
export const SEARCH_PAGE_SIZE = 36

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

function ratingOf(value: string) {
  return /^[1-5]$/.test(value) ? Number(value) : undefined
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
    category: categorySlug(single(raw[CATEGORY_PARAM])),
    provinceCode: matching(
      single(raw.provinceCode),
      shop.catalogSearchSearchProductsQueryProvinceCodeRegExp
    ),
    minPrice,
    maxPrice,
    stock: oneOf(single(raw.stock), STOCK_FILTERS) ?? "ConHang",
    minRating: ratingOf(single(raw.minRating)),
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
  if (next.category) query[CATEGORY_PARAM] = next.category
  if (next.provinceCode) query.provinceCode = next.provinceCode
  if (next.minPrice) query.minPrice = next.minPrice
  if (next.maxPrice) query.maxPrice = next.maxPrice
  if (next.stock !== "ConHang") query.stock = next.stock
  if (next.minRating) query.minRating = String(next.minRating)
  if (next.sort) query.sort = next.sort
  return query
}

/**
 * Nguồn danh sách sản phẩm: có từ khóa thì gọi `GET /search`, không có thì
 * duyệt `GET /products` với cùng bộ lọc. "relevance" chỉ có nghĩa khi tìm kiếm.
 */
export function productSource(
  filters: CatalogFilters,
  limit: number,
  categoryIds: CategoryIds = new Map()
) {
  const categoryId = filters.category
    ? categoryIds.get(filters.category)
    : undefined
  const common = {
    limit,
    ...(categoryId && { categoryId }),
    ...(filters.provinceCode && { provinceCode: filters.provinceCode }),
    ...(filters.minPrice && { minPrice: filters.minPrice }),
    ...(filters.maxPrice && { maxPrice: filters.maxPrice }),
    ...(filters.stock !== "ConHang" && { stockStatus: filters.stock }),
    ...(filters.minRating && { minRating: filters.minRating }),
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

/** Tham số sản phẩm của gian hàng theo slug danh mục shop và sắp xếp. */
export function storeProductParams(
  raw: RawSearchParams,
  limit: number,
  categoryIds: CategoryIds
): StoreProductParams {
  const slug = categorySlug(single(raw[CATEGORY_PARAM]))
  const category = slug ? categoryIds.get(slug) : undefined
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
