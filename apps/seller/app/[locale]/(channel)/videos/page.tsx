import { Suspense } from "react"

import { SellerVideoList } from "@/components/seller-growth/video-list"

export default function SellerVideosPage() {
  return (
    <Suspense>
      <SellerVideoList />
    </Suspense>
  )
}
