import { getTranslations } from "next-intl/server"

import { parseReviewFilters } from "@/components/seller-engage/seller-engage-helpers"
import { SellerReviews } from "@/components/seller-engage/seller-reviews"
import { parseStoreId } from "@/components/seller/seller-helpers"
import { SellerSelectStore } from "@/components/seller/seller-query-state"
import { SellerPageHeader } from "@/components/seller/seller-ui"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

export default async function Page({
  searchParams,
}: {
  searchParams: SearchParams
}) {
  const params = await searchParams
  const storeId = parseStoreId(
    typeof params.store === "string" ? params.store : undefined
  )
  if (!storeId) {
    const t = await getTranslations("sellerEngage.reviews")
    return (
      <section className="space-y-6">
        <SellerPageHeader title={t("title")} />
        <SellerSelectStore />
      </section>
    )
  }
  const filters = parseReviewFilters(params)
  // key theo cửa hàng và bộ lọc để chồng cursor trở về trang đầu khi đổi lọc.
  return (
    <SellerReviews
      key={`${storeId}-${JSON.stringify(filters)}`}
      storeId={storeId}
      filters={filters}
    />
  )
}
