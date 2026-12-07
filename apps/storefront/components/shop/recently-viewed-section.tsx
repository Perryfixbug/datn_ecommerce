"use client"

import { getPublicProductsGetProductDetailQueryOptions } from "@shared/api-client/shop"
import { useQueries } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect, useState } from "react"

import { ShopProductCard } from "@/components/shop/shop-product-card"
import type { ProductCard, ProductDetail } from "@/components/shop/shop-types"
import { readRecentProducts } from "@/lib/recent-products"

/** Số sản phẩm vừa xem hiển thị mặc định (mỗi sản phẩm một request chi tiết). */
export const RECENTLY_VIEWED_LIMIT = 8

/** Chi tiết sản phẩm công khai → thẻ sản phẩm dùng chung. */
export function detailToCard(detail: ProductDetail): ProductCard {
  return {
    productId: detail.productId,
    code: detail.code,
    name: detail.name,
    image: detail.images[0] ?? null,
    price: detail.price,
    maxPrice: detail.maxPrice,
    inStock: detail.inStock,
    storeId: detail.store.storeId,
    storeCode: detail.store.code,
    storeName: detail.store.name,
    provinceName: detail.store.provinceName,
    ratingAverage: detail.ratingAverage,
    reviewCount: detail.reviewCount,
    soldCount: detail.soldCount,
  }
}

/**
 * "Sản phẩm bạn đã xem": đọc ID từ cookie vừa xem (chỉ có ở trình duyệt) rồi
 * lấy chi tiết từng sản phẩm qua API công khai. Sản phẩm đã ẩn/khóa trả 404 và
 * bị bỏ qua; không còn sản phẩm nào thì ẩn cả mục.
 */
export function RecentlyViewedSection({
  excludeProductId,
  limit = RECENTLY_VIEWED_LIMIT,
  inset = true,
}: {
  excludeProductId?: string
  limit?: number
  /** false khi nằm trong khung đã giới hạn bề rộng (vd. trang tài khoản). */
  inset?: boolean
}) {
  const t = useTranslations("shop.recentlyViewed")
  // Đọc cookie sau khi mount để HTML server và client khớp nhau khi hydrate.
  const [ids, setIds] = useState<string[]>([])
  useEffect(() => {
    setIds(
      readRecentProducts()
        .filter((id) => id !== excludeProductId)
        .slice(0, limit)
    )
  }, [excludeProductId, limit])

  const details = useQueries({
    queries: ids.map((id) =>
      getPublicProductsGetProductDetailQueryOptions(id, {
        query: { retry: false, staleTime: 60_000 },
      })
    ),
  })
  const products = details.flatMap((query) =>
    query.data ? [detailToCard(query.data)] : []
  )
  if (!products.length) return null

  return (
    <section
      className={`${inset ? "anha-shop-width" : ""} mt-12 border-t border-[#ddd5cb] pt-8`}
    >
      <h2 className="text-[28px] font-semibold text-[#252821]">{t("title")}</h2>
      <ul className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 lg:gap-6">
        {products.map((product) => (
          <li key={product.productId}>
            <ShopProductCard product={product} />
          </li>
        ))}
      </ul>
    </section>
  )
}
