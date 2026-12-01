import { Suspense } from "react"

import { SellerStoreInfo } from "@/components/seller/seller-store-info"

export default function Page() {
  return (
    <Suspense>
      <SellerStoreInfo />
    </Suspense>
  )
}
