import { Suspense } from "react"

import { SellerStores } from "@/components/seller/seller-stores"

export default function Page() {
  return (
    <Suspense>
      <SellerStores />
    </Suspense>
  )
}
