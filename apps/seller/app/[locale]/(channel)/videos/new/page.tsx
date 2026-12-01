import { Suspense } from "react"

import { SellerVideoCreate } from "@/components/seller-growth/video-form"

export default function SellerVideoCreatePage() {
  return (
    <Suspense>
      <SellerVideoCreate />
    </Suspense>
  )
}
