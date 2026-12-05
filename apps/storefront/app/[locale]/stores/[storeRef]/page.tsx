import {
  publicStoresByCodeGetPublicStoreByCode,
  publicStoresGetPublicStore,
  publicLivestreamsListLivestreams,
  publicShortVideosListShortVideos,
  publicStoresListStoreProducts,
} from "@shared/api-client/shop"
import { categorySlugIndex, storePath } from "@shared/ui/lib/public-refs"
import { Radio } from "lucide-react"
import { getTranslations } from "next-intl/server"
import {
  AnhaStorefront,
  ProductListSection,
} from "@/components/anha-storefront"
import { StoreReviewsSection } from "@/components/engage/store-reviews-section"
import { searchActionFor } from "@/components/shop/shop-helpers"
import { ShopProductFeed } from "@/components/shop/shop-product-feed"
import {
  categoryQuery,
  PRODUCT_SORTS,
  SEARCH_PAGE_SIZE,
  storeProductParams,
  type RawSearchParams,
} from "@/components/shop/shop-search-params"
import { ShopState } from "@/components/shop/shop-state"
import {
  ShopStoreCategories,
  ShopStoreProfile,
} from "@/components/shop/shop-store-profile"
import { VideoCard } from "@/components/videos/video-card"
import { Link } from "@/i18n/navigation"
import { loadCatalog } from "@/lib/catalog"
import { loadByPublicRef } from "@/lib/public-ref"

/** Số video ngắn hiện trên trang gian hàng. */
const STORE_VIDEOS = 6

const pill =
  "inline-flex h-8 items-center rounded-full border border-[#d8ccbe] bg-white px-3.5 text-xs font-semibold text-[#252821] hover:border-[#247456] hover:text-[#247456] aria-[current=page]:border-[#247456] aria-[current=page]:bg-[#e3efe8] aria-[current=page]:text-[#163a2d]"

/** Trang gian hàng công khai (C-018, C-019). Gian hàng không công khai trả 404. */
export default async function StorePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; storeRef: string }>
  searchParams: Promise<RawSearchParams>
}) {
  const [{ locale, storeRef }, query] = await Promise.all([
    params,
    searchParams,
  ])
  const [t, tv, store] = await Promise.all([
    getTranslations("shop.store"),
    getTranslations("live.videos"),
    loadByPublicRef({
      ref: storeRef,
      locale,
      pathOf: storePath,
      // Giữ sắp xếp/lọc khi chuyển về URL chuẩn (id cũ thì bỏ lọc kiểu cũ).
      query: Object.fromEntries(
        Object.entries(query).filter(
          (entry): entry is [string, string] => typeof entry[1] === "string"
        )
      ),
      byId: publicStoresGetPublicStore,
      byCode: publicStoresByCodeGetPublicStoreByCode,
    }),
  ])

  if (store.status !== "ready")
    return (
      <AnhaStorefront search="" searchAction={searchActionFor(locale)}>
        <section className="anha-shop-width py-10">
          <div
            role="alert"
            className="rounded-lg bg-[#f3efe9] px-6 py-12 text-center"
          >
            <h1 className="text-2xl font-semibold text-[#252821]">
              {t("unavailableTitle")}
            </h1>
            <p className="mt-2 text-sm text-[#6b6863]">
              {store.status === "unavailable"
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
        </section>
      </AnhaStorefront>
    )

  const data = store.data
  const id = encodeURIComponent(data.storeId)
  const base = storePath(data)
  // Danh mục shop trên URL theo slug-path tên (`danh-muc=`), không theo id.
  const { slugById, idBySlug } = categorySlugIndex(data.categories)
  const productParams = storeProductParams(query, SEARCH_PAGE_SIZE, idBySlug)
  const [products, lives, videos] = await Promise.all([
    loadCatalog((options) =>
      publicStoresListStoreProducts(id, productParams, options)
    ),
    // Huy hiệu "Đang live": lỗi tải phiên không chặn trang cửa hàng.
    loadCatalog((options) =>
      publicLivestreamsListLivestreams(
        { storeId: data.storeId, limit: 1 },
        options
      )
    ),
    // Video ngắn của shop: lỗi tải chỉ ẩn mục, không chặn trang.
    loadCatalog((options) =>
      publicShortVideosListShortVideos(
        { storeId: data.storeId, limit: STORE_VIDEOS },
        options
      )
    ),
  ])
  const live = lives.status === "ready" ? lives.data.items[0] : undefined
  const storeVideos = videos.status === "ready" ? videos.data.items : []
  const featured = data.categories.filter((item) =>
    data.featuredCategoryIds.includes(item.categoryId)
  )
  const sortQuery = (sort?: string) => ({
    ...categoryQuery(
      productParams.shopCategoryId && slugById.get(productParams.shopCategoryId)
    ),
    ...(sort && { sort }),
  })

  return (
    <AnhaStorefront search="" searchAction={searchActionFor(locale)}>
      <ShopStoreProfile store={data} />
      {live && (
        <section className="anha-shop-width mt-4">
          <Link
            href={`/live/${live.streamId}`}
            className="flex items-center gap-3 rounded-lg border border-[#f1c7c2] bg-[#fdf3f2] px-4 py-3 hover:border-[#d92d20]"
          >
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#d92d20] px-2.5 py-1 text-xs font-semibold text-white">
              <Radio aria-hidden className="size-3" />
              {t("liveBadge")}
            </span>
            <span className="min-w-0 truncate text-sm font-semibold text-[#252821]">
              {live.title}
            </span>
            <span className="ml-auto shrink-0 text-sm font-semibold text-[#b42318]">
              {t("watchLive")}
            </span>
          </Link>
        </section>
      )}
      {data.featuredProducts.length > 0 && (
        <ProductListSection
          divider={false}
          title={t("featured")}
          result={{
            status: "ready",
            data: { items: data.featuredProducts },
          }}
        />
      )}
      {storeVideos.length > 0 && (
        <section
          aria-labelledby="store-videos"
          className="anha-shop-width mt-12"
        >
          <div className="flex items-baseline justify-between gap-4">
            <h2
              id="store-videos"
              className="text-[28px] font-semibold text-[#252821]"
            >
              {tv("storeTitle")}
            </h2>
            <Link
              href={{ pathname: "/live", query: { storeId: data.storeId } }}
              className="text-sm font-semibold text-[#247456] hover:underline"
            >
              {tv("storeAll")}
            </Link>
          </div>
          <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {storeVideos.map((video) => (
              <li key={video.videoId}>
                <VideoCard video={video} showStore={false} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="anha-shop-width mt-12 grid items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <ShopStoreCategories
          store={data}
          active={productParams.shopCategoryId}
        />
        <div>
          <h2 className="text-[28px] font-semibold text-[#252821]">
            {t("productsTitle")}
          </h2>
          {featured.length > 0 && (
            <ul
              aria-label={t("featuredCategories")}
              className="mt-3 flex flex-wrap gap-2"
            >
              {featured.map((category) => (
                <li key={category.categoryId}>
                  <Link
                    href={{
                      pathname: base,
                      query: categoryQuery(slugById.get(category.categoryId)),
                    }}
                    aria-current={
                      productParams.shopCategoryId === category.categoryId
                        ? "page"
                        : undefined
                    }
                    className={pill}
                  >
                    {category.name}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <nav
            aria-label={t("sort")}
            className="mt-4 flex flex-wrap items-center gap-2"
          >
            <span className="text-xs text-[#6b6863]">{t("sort")}</span>
            {PRODUCT_SORTS.filter((sort) => sort !== "relevance").map(
              (sort) => (
                <Link
                  key={sort}
                  href={{
                    pathname: base,
                    query: sortQuery(sort === "newest" ? undefined : sort),
                  }}
                  aria-current={
                    (productParams.sort ?? "newest") === sort
                      ? "page"
                      : undefined
                  }
                  className={pill}
                >
                  {t(`sortOptions.${sort}`)}
                </Link>
              )
            )}
          </nav>
          <div className="mt-5">
            {products.status === "unavailable" ? (
              <ShopState kind="unavailable" />
            ) : (
              <ShopProductFeed
                source={{ kind: "store", storeId: id, params: productParams }}
                initialPage={products.status === "ready" ? products.data : null}
                emptyMessage={t("empty")}
              />
            )}
          </div>
        </div>
      </section>
      <section className="anha-shop-width mt-12">
        <StoreReviewsSection storeId={data.storeId} />
      </section>
    </AnhaStorefront>
  )
}
