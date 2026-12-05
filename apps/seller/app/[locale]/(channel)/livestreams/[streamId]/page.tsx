import { notFound } from "next/navigation"
import { Suspense } from "react"

import { parseStoreId } from "@/components/seller/seller-helpers"
import { SellerLivestreamRoom } from "@/components/seller-growth/livestream-room"

export default async function SellerLivestreamRoomPage({
  params,
}: {
  params: Promise<{ streamId: string }>
}) {
  // ID phiên cùng định dạng chuỗi thập phân dương như ID cửa hàng.
  const streamId = parseStoreId((await params).streamId)
  if (!streamId) notFound()
  return (
    <Suspense>
      <SellerLivestreamRoom streamId={streamId} />
    </Suspense>
  )
}
