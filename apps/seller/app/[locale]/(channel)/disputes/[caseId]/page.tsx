import { getTranslations } from "next-intl/server"
import { notFound } from "next/navigation"

import { decodeRouteParam } from "@/components/seller-engage/engage-helpers"
import { SellerDisputeDetail } from "@/components/seller-engage/seller-dispute-detail"
import { isDisputeId } from "@/components/seller-engage/seller-engage-helpers"
import { parseStoreId } from "@/components/seller/seller-helpers"
import { SellerSelectStore } from "@/components/seller/seller-query-state"
import { SellerPageHeader } from "@/components/seller/seller-ui"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ caseId: string }>
  searchParams: SearchParams
}) {
  const [{ caseId: rawCaseId }, query] = await Promise.all([
    params,
    searchParams,
  ])
  // ID tranh chấp dạng dispute:orderId:storeId; Next có thể giữ dạng mã hóa.
  const caseId = decodeRouteParam(rawCaseId)
  if (!isDisputeId(caseId)) notFound()
  const storeId = parseStoreId(
    typeof query.store === "string" ? query.store : undefined
  )
  if (!storeId) {
    const t = await getTranslations("sellerEngage.disputes")
    return (
      <section className="space-y-6">
        <SellerPageHeader title={t("title")} />
        <SellerSelectStore auto={false} />
      </section>
    )
  }
  return (
    <SellerDisputeDetail
      key={`${storeId}-${caseId}`}
      storeId={storeId}
      caseId={caseId}
    />
  )
}
