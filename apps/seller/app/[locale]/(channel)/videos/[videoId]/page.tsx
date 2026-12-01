import { notFound } from "next/navigation"
import { Suspense } from "react"

import { parseStoreId } from "@/components/seller/seller-helpers"
import { SellerVideoEdit } from "@/components/seller-growth/video-form"

export default async function SellerVideoEditPage({
  params,
}: {
  params: Promise<{ videoId: string }>
}) {
  // ID video cùng định dạng chuỗi thập phân dương như ID cửa hàng.
  const videoId = parseStoreId((await params).videoId)
  if (!videoId) notFound()
  return (
    <Suspense>
      <SellerVideoEdit videoId={videoId} />
    </Suspense>
  )
}
