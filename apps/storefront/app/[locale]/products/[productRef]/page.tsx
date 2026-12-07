import {
  publicProductsByCodeGetProductDetailByCode,
  publicProductsGetProductDetail,
  publicStoresListStoreProducts,
} from "@shared/api-client/shop"
import { productPath, storePath } from "@shared/ui/lib/public-refs"
import { ArrowLeft } from "lucide-react"
import { getTranslations } from "next-intl/server"
import {
  AnhaStorefront,
  ProductListSection,
} from "@/components/anha-storefront"
import { AnhaProduct } from "@/components/anha-product"
import { ProductViewTracker } from "@/components/shop/product-view-tracker"
import { RecentlyViewedSection } from "@/components/shop/recently-viewed-section"
import { ProductReviewsSection } from "@/components/engage/product-reviews-section"
import { searchActionFor } from "@/components/shop/shop-helpers"
import { Link } from "@/i18n/navigation"
import { loadCatalog } from "@/lib/catalog"
import { loadRecommendations } from "@/lib/recommendations"
import { loadByPublicRef } from "@/lib/public-ref"

const STORE_PRODUCTS = 4
const SUGGESTIONS = 8

/** Chi tiết sản phẩm (C-020–C-024) kèm đánh giá, sản phẩm cửa hàng và gợi ý. */
export default async function ProductPage({
  params,
}: {
  params: Promise<{ locale: string; productRef: string }>
}) {
  const { locale, productRef } = await params
  const [t, product] = await Promise.all([
    getTranslations("shop.product"),
    loadByPublicRef({
      ref: productRef,
      locale,
      pathOf: productPath,
      byId: publicProductsGetProductDetail,
      byCode: publicProductsByCodeGetProductDetailByCode,
    }),
  ])

  const ready = product.status === "ready" ? product.data : null
  const [storeProducts, suggestions] = ready
    ? await Promise.all([
        loadCatalog((options) =>
          publicStoresListStoreProducts(
            encodeURIComponent(ready.store.storeId),
            { limit: STORE_PRODUCTS + 1 },
            options
          )
        ),
        loadRecommendations({
          productId: ready.productId,
          limit: SUGGESTIONS,
        }),
      ])
    : [null, null]

  return (
    <AnhaStorefront search="" searchAction={searchActionFor(locale)}>
      <section className="anha-shop-width pt-8">
        <Link
          href="/search"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#247456] hover:underline"
        >
          <ArrowLeft aria-hidden className="size-4" />
          {t("back")}
        </Link>
        {ready ? (
          <div className="mt-5">
            <ProductViewTracker productId={ready.productId} />
            <AnhaProduct product={ready} />
          </div>
        ) : (
          <div
            role="alert"
            className="mt-6 rounded-lg bg-[#f3efe9] px-6 py-12 text-center"
          >
            <h1 className="text-2xl font-semibold text-[#252821]">
              {t("unavailableTitle")}
            </h1>
            <p className="mt-2 text-sm text-[#6b6863]">
              {product.status === "unavailable"
                ? t("unavailableBody")
                : t("errorBody")}
            </p>
            <Link
              href="/"
              className="mt-6 inline-grid h-11 place-items-center rounded-full bg-[#65be9c] px-6 text-sm font-semibold text-[#163a2d] hover:bg-[#57b08e]"
            >
              {t("backHome")}
            </Link>
          </div>
        )}
      </section>
      {ready && (
        <section className="anha-shop-width mt-10">
          <ProductReviewsSection productId={ready.productId} />
        </section>
      )}
      {ready && storeProducts && (
        <ProductListSection
          title={t("storeProducts")}
          result={
            storeProducts.status === "ready"
              ? {
                  status: "ready",
                  data: {
                    items: storeProducts.data.items
                      .filter((item) => item.productId !== ready.productId)
                      .slice(0, STORE_PRODUCTS),
                  },
                }
              : storeProducts
          }
          more={{
            href: storePath(ready.store),
            label: t("viewStore"),
          }}
        />
      )}
      {ready && suggestions && (
        <ProductListSection
          title={t("suggestions")}
          result={suggestions}
          more={{ href: "/search", label: t("more") }}
        />
      )}
      {ready && <RecentlyViewedSection excludeProductId={ready.productId} />}
    </AnhaStorefront>
  )
}
