import { Suspense } from "react"

import { SellerDecoration } from "@/components/seller/seller-decoration"

export default function Page() {
  return (
    <Suspense>
      <SellerDecoration />
    </Suspense>
  )
}
