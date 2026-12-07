import {
  catalogSearchSearchProducts,
  catalogSearchSearchStores,
  publicProductsListProducts,
} from "@shared/api-client/shop"
import { getTranslations } from "next-intl/server"
import { AnhaStorefront } from "@/components/anha-storefront"
import { searchActionFor } from "@/components/shop/shop-helpers"
import { ShopProductFeed } from "@/components/shop/shop-product-feed"
import { ShopSearchFilters } from "@/components/shop/shop-search-filters"
import {
  filtersToQuery,
  parseCatalogFilters,
  productSource,
  SEARCH_PAGE_SIZE,
  storeSearchParams,
  type RawSearchParams,
} from "@/components/shop/shop-search-params"
import { ShopState } from "@/components/shop/shop-state"
import { ShopStoreFeed } from "@/components/shop/shop-store-feed"
import { Link } from "@/i18n/navigation"
import { loadCatalog } from "@/lib/catalog"
import { loadCategoryIndex } from "@/lib/public-ref"

const tabClass =
  "border-b-2 border-transparent px-1 pb-2 text-sm font-semibold text-[#6b6863] hover:text-[#247456] aria-[current=page]:border-[#247456] aria-[current=page]:text-[#247456]"

/** Kết quả tìm kiếm/duyệt sản phẩm và cửa hàng (C-014–C-017). */
export default async function SearchPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<RawSearchParams>
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams])
  const t = await getTranslations("shop.search")
  const filters = parseCatalogFilters(query)
  const stores = storeSearchParams(filters, SEARCH_PAGE_SIZE)
  // Chỉ tra slug danh mục khi URL có lọc danh mục.
  const categories = filters.category ? await loadCategoryIndex() : null
  const source = productSource(filters, SEARCH_PAGE_SIZE, categories?.idBySlug)

  const [storeResult, productResult] = await Promise.all([
    filters.tab === "stores" && stores
      ? loadCatalog((options) => catalogSearchSearchStores(stores, options))
      : null,
    // Trang đầu xin kèm số đếm cho bộ lọc; các trang tải thêm thì không.
    filters.tab === "products"
      ? loadCatalog((options) =>
          source.kind === "search"
            ? catalogSearchSearchProducts(
                { ...source.params, facets: "true" },
                options
              )
            : publicProductsListProducts(
                { ...source.params, facets: "true" },
                options
              )
        )
      : null,
  ])
  const total =
    productResult?.status === "ready"
      ? productResult.data.total
      : storeResult?.status === "ready"
        ? storeResult.data.total
        : null

  return (
    <AnhaStorefront search={filters.q} searchAction={searchActionFor(locale)}>
      <div className="anha-shop-width py-8">
        <h1 className="text-[28px] font-semibold text-[#252821]">
          {filters.q ? t("resultsFor", { query: filters.q }) : t("browse")}
        </h1>
        {total != null && (
          <p className="mt-1 text-sm text-[#6b6863]">
            {filters.tab === "stores"
              ? t("storeTotal", { count: total })
              : t("productTotal", { count: total })}
          </p>
        )}
        {filters.q && (
          <nav aria-label={t("tabs")} className="mt-5 flex gap-6">
            <Link
              href={{
                pathname: "/search",
                query: filtersToQuery(filters, { tab: "products" }),
              }}
              aria-current={filters.tab === "products" ? "page" : undefined}
              className={tabClass}
            >
              {t("productsTab")}
            </Link>
            <Link
              href={{
                pathname: "/search",
                query: filtersToQuery(filters, { tab: "stores" }),
              }}
              aria-current={filters.tab === "stores" ? "page" : undefined}
              className={tabClass}
            >
              {t("storesTab")}
            </Link>
          </nav>
        )}
        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
          <ShopSearchFilters
            key={JSON.stringify(filters)}
            filters={filters}
            facets={
              productResult?.status === "ready"
                ? (productResult.data.facets ?? null)
                : null
            }
          />
          <div>
            {filters.tab === "stores" && stores ? (
              storeResult?.status === "unavailable" ? (
                <ShopState kind="unavailable" />
              ) : (
                <ShopStoreFeed
                  params={stores}
                  initialPage={
                    storeResult?.status === "ready" ? storeResult.data : null
                  }
                />
              )
            ) : productResult?.status === "unavailable" ? (
              <ShopState kind="unavailable" />
            ) : (
              <ShopProductFeed
                source={source}
                initialPage={
                  productResult?.status === "ready" ? productResult.data : null
                }
                emptyMessage={
                  filters.stock === "ConHang" ? t("emptyInStock") : undefined
                }
              />
            )}
          </div>
        </div>
      </div>
    </AnhaStorefront>
  )
}
