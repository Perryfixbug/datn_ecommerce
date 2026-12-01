import * as shop from "@shared/api-contract/shop"
import { notFound } from "next/navigation"

import { BuyerOrderDetails } from "@/components/anha-buyer-orders"
import { decodeRouteParam } from "@/components/engage/engage-helpers"

/** Chi tiết đơn shop theo mã đơn shop (DS…) trên URL, không dùng id nội bộ. */
export default async function OrderPage({
  params,
}: {
  params: Promise<{ orderCode: string }>
}) {
  const code = decodeRouteParam((await params).orderCode)
  if (!shop.buyerOrdersGetBuyerOrderByCodePathStoreOrderCodeRegExp.test(code))
    notFound()
  return <BuyerOrderDetails storeOrderCode={code.toUpperCase()} />
}
