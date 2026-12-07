import type {
  catalogSearchSearchStores,
  publicProductsGetProductDetail,
  publicProductsListProducts,
  publicStoresGetPublicStore,
  shopHomepageGetPublicHomepage,
} from "@shared/api-client/shop"

// Kiểu dữ liệu màn hình người mua suy ra từ hàm fetch được sinh, vì model
// của client không được export trực tiếp.

export type ProductPage = Awaited<ReturnType<typeof publicProductsListProducts>>
export type ProductCard = ProductPage["items"][number]
export type ProductFacets = NonNullable<ProductPage["facets"]>
export type ProductDetail = Awaited<
  ReturnType<typeof publicProductsGetProductDetail>
>
export type ProductVariant = ProductDetail["variants"][number]
export type StorePage = Awaited<ReturnType<typeof catalogSearchSearchStores>>
export type StoreCard = StorePage["items"][number]
export type PublicStore = Awaited<ReturnType<typeof publicStoresGetPublicStore>>
type PublicHomepage = Awaited<ReturnType<typeof shopHomepageGetPublicHomepage>>
export type HomepageItem = PublicHomepage["items"][number]
