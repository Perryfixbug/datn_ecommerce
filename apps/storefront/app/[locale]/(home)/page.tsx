import {
  publicProductsListProducts,
  publicProductsListRecommendations,
  shopHomepageGetPublicHomepage,
} from "@shared/api-client/shop"
import { getTranslations } from "next-intl/server"
import {
  AnhaStorefront,
  Hero,
  HighlightedRooms,
  HomepageSections,
  ProductListSection,
  ProductSection,
  RoomNavigation,
} from "@/components/anha-storefront"
import { searchActionFor } from "@/components/shop/shop-helpers"
import {
  HOME_PAGE_SIZE,
  parseCatalogFilters,
  filtersToQuery,
  type RawSearchParams,
} from "@/components/shop/shop-search-params"
import { redirect } from "@/i18n/navigation"
import { loadCatalog } from "@/lib/catalog"

export default async function HomePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<RawSearchParams>
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams])
  // Liên kết cũ dạng `/?q=` chuyển sang trang tìm kiếm riêng.
  const filters = parseCatalogFilters(query)
  if (filters.q)
    redirect({
      href: { pathname: "/search", query: filtersToQuery(filters) },
      locale,
    })

  const productParams = { limit: HOME_PAGE_SIZE }
  const [t, homepage, products, recommendations] = await Promise.all([
    getTranslations("shop.home"),
    loadCatalog((options) => shopHomepageGetPublicHomepage(options)),
    loadCatalog((options) =>
      publicProductsListProducts(productParams, options)
    ),
    loadCatalog((options) =>
      publicProductsListRecommendations({ limit: HOME_PAGE_SIZE }, options)
    ),
  ])

  const items = homepage.status === "ready" ? homepage.data.items : []
  const banner = items.find((item) => item.kind === "banner") ?? null

  return (
    <AnhaStorefront search="" searchAction={searchActionFor(locale)}>
      <Hero banner={banner} />
      <HighlightedRooms />
      <HomepageSections items={items.filter((item) => item !== banner)} />
      <ProductSection
        title={t("latest")}
        source={{ kind: "products", params: productParams }}
        initial={products}
      />
      <RoomNavigation />
      <ProductListSection
        title={t("suggestions")}
        result={recommendations}
        more={{ href: "/search", label: t("more") }}
      />
    </AnhaStorefront>
  )
}
