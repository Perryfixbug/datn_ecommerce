import { Suspense } from "react"

import { SellerOverview } from "@/components/seller/seller-overview"

export default function SellerPage() {
  return (
    <Suspense>
      <SellerOverview />
    </Suspense>
  )
}
