"use client"

import {
  catalogSearchSearchStores,
  getCatalogSearchSearchStoresQueryKey,
} from "@shared/api-client/shop"
import { useInfiniteQuery } from "@tanstack/react-query"
import { MapPin, Star, Store } from "lucide-react"
import { useTranslations } from "next-intl"
import { useEffect } from "react"
import { toast } from "sonner"
import { storePath } from "@shared/ui/lib/public-refs"
import { Link } from "@/i18n/navigation"
import {
  backgroundImage,
  formatRating,
  formatResponseRate,
  isDisplayableImage,
  loadFailureOf,
} from "./shop-helpers"
import type { StoreSearchParams } from "./shop-search-params"
import { ShopState } from "./shop-state"
import type { StoreCard, StorePage } from "./shop-types"

/** Thẻ cửa hàng trong kết quả tìm kiếm theo khung Figma ket-qua-cua-hang. */
function ShopStoreCard({ store }: { store: StoreCard }) {
  const t = useTranslations("shop.search")
  const rating = formatRating(store.ratingAverage)
  const response = formatResponseRate(store.responseRate)
  return (
    <article className="relative flex items-center gap-4 rounded-lg bg-[#f3efe9] p-4">
      <span
        aria-hidden
        className="grid size-16 shrink-0 place-items-center rounded-full bg-[#e3efe8] bg-cover bg-center text-[#247456]"
        style={
          isDisplayableImage(store.imageUrl)
            ? { backgroundImage: backgroundImage(store.imageUrl) }
            : undefined
        }
      >
        {!isDisplayableImage(store.imageUrl) && <Store className="size-6" />}
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-base font-semibold text-[#252821]">
          <Link
            href={storePath(store)}
            className="after:absolute after:inset-0"
          >
            {store.name}
          </Link>
        </h3>
        <p className="mt-1 flex items-center gap-1 text-xs text-[#6b6863]">
          <MapPin aria-hidden className="size-3.5" />
          {store.provinceName}
        </p>
        <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#6b6863]">
          <div className="flex items-center gap-1">
            <Star
              aria-hidden
              className="size-3.5 fill-[#c98a2b] text-[#c98a2b]"
            />
            <dt className="sr-only">{t("storeRating")}</dt>
            <dd>
              {rating
                ? t("ratingValue", { rating, count: store.reviewCount })
                : t("noRating")}
            </dd>
          </div>
          <div className="flex gap-1">
            <dt>{t("responseRate")}</dt>
            <dd className="font-semibold text-[#252821]">
              {response ?? t("notEnoughData")}
            </dd>
          </div>
          <div className="flex gap-1">
            <dt>{t("products")}</dt>
            <dd className="font-semibold text-[#252821]">
              {store.productCount}
            </dd>
          </div>
        </dl>
      </div>
    </article>
  )
}

/** Danh sách cửa hàng có "Xem thêm" bằng cursor; trang đầu tải ở server. */
export function ShopStoreFeed({
  params,
  initialPage,
}: {
  params: StoreSearchParams
  initialPage?: StorePage | null
}) {
  const t = useTranslations("shop")
  const feed = useInfiniteQuery({
    queryKey: [...getCatalogSearchSearchStoresQueryKey(params), "feed"],
    queryFn: ({ pageParam, signal }) =>
      catalogSearchSearchStores(
        { ...params, ...(pageParam && { cursor: pageParam }) },
        undefined,
        signal
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    ...(initialPage && {
      initialData: { pages: [initialPage], pageParams: [undefined] },
    }),
    staleTime: 60_000,
    retry: false,
  })

  const loadMoreFailed = feed.isFetchNextPageError
  useEffect(() => {
    if (loadMoreFailed) toast.error(t("catalog.loadMoreError"))
  }, [loadMoreFailed, t])

  if (feed.isPending) return <ShopState kind="loading" />
  if (feed.isError && !feed.data)
    return (
      <ShopState
        kind={
          loadFailureOf(feed.error) === "unavailable" ? "unavailable" : "error"
        }
        onRetry={() => void feed.refetch()}
      />
    )
  const stores = feed.data.pages.flatMap((page) => page.items)
  if (!stores.length)
    return <ShopState kind="empty" message={t("search.noStores")} />

  return (
    <>
      <ul className="grid gap-4 md:grid-cols-2">
        {stores.map((store) => (
          <li key={store.storeId}>
            <ShopStoreCard store={store} />
          </li>
        ))}
      </ul>
      {feed.hasNextPage && (
        <button
          type="button"
          className="anha-shop-more disabled:opacity-50"
          disabled={feed.isFetchingNextPage}
          aria-busy={feed.isFetchingNextPage}
          onClick={() => void feed.fetchNextPage()}
        >
          {feed.isFetchingNextPage ? t("catalog.loadingMore") : t("home.more")}
        </button>
      )}
    </>
  )
}
