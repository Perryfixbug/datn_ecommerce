import { getTranslations } from "next-intl/server"
import { notFound } from "next/navigation"

import { decodeRouteParam } from "@/components/seller-engage/engage-helpers"
import { SellerDisputeDetail } from "@/components/seller-engage/seller-dispute-detail"
import { isDisputeId } from "@/components/seller-engage/seller-engage-helpers"
import { SellerSelectStore } from "@/components/seller/seller-query-state"
import { SellerPageHeader } from "@/components/seller/seller-ui"
import { getSelectedStoreId } from "@/lib/selected-store-server"

export default async function Page({
  params,
}: {
  params: Promise<{ caseId: string }>
}) {
  const { caseId: rawCaseId } = await params
  // ID tranh chấp dạng dispute:orderId:storeId; Next có thể giữ dạng mã hóa.
  const caseId = decodeRouteParam(rawCaseId)
  if (!isDisputeId(caseId)) notFound()
  const storeId = await getSelectedStoreId()
  if (!storeId) {
    const t = await getTranslations("sellerEngage.disputes")
    return (
      <section className="space-y-6">
        <SellerPageHeader title={t("title")} />
        <SellerSelectStore />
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
