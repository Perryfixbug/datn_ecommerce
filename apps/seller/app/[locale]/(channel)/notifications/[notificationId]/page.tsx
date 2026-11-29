import { notFound } from "next/navigation"

import { SellerNotificationDetail } from "@/components/seller-engage/seller-notifications"
import { parseStoreId } from "@/components/seller/seller-helpers"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ notificationId: string }>
  searchParams: SearchParams
}) {
  const [{ notificationId: rawId }, query] = await Promise.all([
    params,
    searchParams,
  ])
  // NotificationId cùng định dạng bigint dương như ID cửa hàng.
  const notificationId = parseStoreId(rawId)
  if (!notificationId) notFound()
  const storeId = parseStoreId(
    typeof query.store === "string" ? query.store : undefined
  )
  return (
    <SellerNotificationDetail
      key={notificationId}
      notificationId={notificationId}
      storeId={storeId}
    />
  )
}
