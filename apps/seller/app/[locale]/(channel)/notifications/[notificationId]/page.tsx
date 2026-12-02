import { notFound } from "next/navigation"

import { SellerNotificationDetail } from "@/components/seller-engage/seller-notifications"
import { parseStoreId } from "@/components/seller/seller-helpers"

export default async function Page({
  params,
}: {
  params: Promise<{ notificationId: string }>
}) {
  const { notificationId: rawId } = await params
  // NotificationId cùng định dạng bigint dương như ID cửa hàng.
  const notificationId = parseStoreId(rawId)
  if (!notificationId) notFound()
  return (
    <SellerNotificationDetail
      key={notificationId}
      notificationId={notificationId}
    />
  )
}
