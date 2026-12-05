import { Suspense } from "react"

import { SellerLivestreamList } from "@/components/seller-growth/livestream-list"

export default function SellerLivestreamsPage() {
  return (
    <Suspense>
      <SellerLivestreamList />
    </Suspense>
  )
}
