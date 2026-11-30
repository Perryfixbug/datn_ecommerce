import * as shop from "@shared/api-contract/shop"

import { ComplaintForm } from "@/components/engage/complaint-form"

/** Gửi khiếu nại; `?order=<mã đơn shop>` điền sẵn đơn mà không lộ id. */
export default async function NewComplaintPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string | string[] }>
}) {
  const { order } = await searchParams
  const code =
    typeof order === "string" &&
    shop.buyerOrdersGetBuyerOrderByCodePathStoreOrderCodeRegExp.test(order)
      ? order.toUpperCase()
      : undefined
  return <ComplaintForm orderCode={code} />
}
