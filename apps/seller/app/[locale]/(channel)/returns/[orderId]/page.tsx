import { getTranslations } from "next-intl/server"
import { notFound } from "next/navigation"

import { parseStoreId } from "@/components/seller/seller-helpers"
import { SellerSelectStore } from "@/components/seller/seller-query-state"
import { SellerPageHeader } from "@/components/seller/seller-ui"
import { ReturnDetail } from "@/components/seller-orders/return-detail"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ orderId: string }>
  searchParams: SearchParams
}) {
  const [{ orderId: rawOrderId }, query] = await Promise.all([
    params,
    searchParams,
  ])
  // ID đơn cùng định dạng ID thập phân dương với ID cửa hàng.
  const orderId = parseStoreId(rawOrderId)
  if (!orderId) notFound()
  const storeId = parseStoreId(
    typeof query.store === "string" ? query.store : undefined
  )
  if (!storeId) {
    const t = await getTranslations("sellerOrders.returns")
    return (
      <section className="space-y-6">
        <SellerPageHeader title={t("title")} />
        <SellerSelectStore auto={false} />
      </section>
    )
  }
  return (
    <ReturnDetail
      key={`${storeId}-${orderId}`}
      storeId={storeId}
      orderId={orderId}
    />
  )
}
