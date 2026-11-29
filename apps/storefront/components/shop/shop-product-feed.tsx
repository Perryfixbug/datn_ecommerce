"use client"

import {
  catalogSearchSearchProducts,
  getCatalogSearchSearchProductsQueryKey,
  getPublicProductsListProductsQueryKey,
  getPublicStoresListStoreProductsQueryKey,
  publicProductsListProducts,
  publicStoresListStoreProducts,
} from "@shared/api-client/shop"
import { useInfiniteQuery } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect } from "react"
import { toast } from "sonner"
import { loadFailureOf } from "./shop-helpers"
import { ShopProductCard } from "./shop-product-card"
import type {
  ProductListParams,
  ProductSearchParams,
  StoreProductParams,
} from "./shop-search-params"
import { ShopState } from "./shop-state"
import type { ProductCard, ProductPage } from "./shop-types"

export type FeedSource =
  | { kind: "products"; params: ProductListParams }
  | { kind: "search"; params: ProductSearchParams }
  | { kind: "store"; storeId: string; params: StoreProductParams }

function feedKey(source: FeedSource) {
  switch (source.kind) {
    case "products":
      return [...getPublicProductsListProductsQueryKey(source.params), "feed"]
    case "search":
      return [...getCatalogSearchSearchProductsQueryKey(source.params), "feed"]
    case "store":
      return [
        ...getPublicStoresListStoreProductsQueryKey(
          source.storeId,
          source.params
        ),
        "feed",
      ]
  }
}

function fetchPage(
  source: FeedSource,
  cursor: string | undefined,
  signal: AbortSignal
): Promise<ProductPage> {
  const page = cursor ? { cursor } : {}
  switch (source.kind) {
    case "products":
      return publicProductsListProducts(
        { ...source.params, ...page },
        undefined,
        signal
      )
    case "search":
      return catalogSearchSearchProducts(
        { ...source.params, ...page },
        undefined,
        signal
      )
    case "store":
      return publicStoresListStoreProducts(
        source.storeId,
        { ...source.params, ...page },
        undefined,
        signal
      )
  }
}

/** Gộp các trang, bỏ sản phẩm trùng khi dữ liệu thay đổi giữa hai lần tải. */
function uniqueProducts(pages: readonly ProductPage[], exclude?: string) {
  const seen = new Set<string>(exclude ? [exclude] : [])
  const items: ProductCard[] = []
  for (const page of pages)
    for (const item of page.items) {
      if (seen.has(item.productId)) continue
      seen.add(item.productId)
      items.push(item)
    }
  return items
}

/**
 * Lưới sản phẩm có nút "Xem thêm" tải trang kế tiếp bằng cursor. Trang đầu
 * được Server Component tải sẵn (initialPage); nếu server không tải được thì
 * client tự gọi lại để người dùng có thể thử lại.
 */
export function ShopProductFeed({
  source,
  initialPage,
  emptyMessage,
  excludeProductId,
}: {
  source: FeedSource
  initialPage?: ProductPage | null
  emptyMessage?: string
  excludeProductId?: string
}) {
  const t = useTranslations("shop")
  const feed = useInfiniteQuery({
    queryKey: feedKey(source),
    queryFn: ({ pageParam, signal }) => fetchPage(source, pageParam, signal),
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

  const products = uniqueProducts(feed.data.pages, excludeProductId)
  if (!products.length) return <ShopState kind="empty" message={emptyMessage} />

  return (
    <>
      <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 lg:gap-6">
        {products.map((product) => (
          <li key={product.productId}>
            <ShopProductCard product={product} />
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
