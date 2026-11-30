import { getTranslations } from "next-intl/server"

import { SellerDisputes } from "@/components/seller-engage/seller-disputes"
import { parseDisputeStatus } from "@/components/seller-engage/seller-engage-helpers"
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
    const t = await getTranslations("sellerEngage.disputes")
    return (
      <section className="space-y-6">
        <SellerPageHeader title={t("title")} />
        <SellerSelectStore />
      </section>
    )
  }
  const status = parseDisputeStatus(params)
  return (
    <SellerDisputes
      key={`${storeId}-${status ?? "all"}`}
      storeId={storeId}
      status={status}
    />
  )
}
