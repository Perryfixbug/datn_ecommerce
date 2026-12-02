import { getTranslations } from "next-intl/server"
import { notFound } from "next/navigation"

import { parseStoreId } from "@/components/seller/seller-helpers"
import { SellerSelectStore } from "@/components/seller/seller-query-state"
import { SellerPageHeader } from "@/components/seller/seller-ui"
import { ReturnDetail } from "@/components/seller-orders/return-detail"
import { getSelectedStoreId } from "@/lib/selected-store-server"

export default async function Page({
  params,
}: {
  params: Promise<{ orderId: string }>
}) {
  const { orderId: rawOrderId } = await params
  // ID đơn cùng định dạng ID thập phân dương với ID cửa hàng.
  const orderId = parseStoreId(rawOrderId)
  if (!orderId) notFound()
  const storeId = await getSelectedStoreId()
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
    <ReturnDetail
      key={`${storeId}-${orderId}`}
      storeId={storeId}
      orderId={orderId}
    />
  )
}
