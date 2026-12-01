import { getTranslations } from "next-intl/server"

import { parseStoreId } from "@/components/seller/seller-helpers"
import { SellerSelectStore } from "@/components/seller/seller-query-state"
import { SellerPageHeader } from "@/components/seller/seller-ui"
import { parseReturnFilters } from "@/components/seller-orders/order-helpers"
import { ReturnList } from "@/components/seller-orders/return-list"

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
    const t = await getTranslations("sellerOrders.returns")
    return (
      <section className="space-y-6">
        <SellerPageHeader title={t("title")} />
        <SellerSelectStore />
      </section>
    )
  }
  return (
    <ReturnList
      key={storeId}
      storeId={storeId}
      filters={parseReturnFilters(params)}
    />
  )
}
