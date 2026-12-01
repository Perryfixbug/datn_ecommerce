import { Suspense } from "react"

import { SellerAccount } from "@/components/seller/seller-account"

export default function Page() {
  return (
    <Suspense>
      <SellerAccount />
    </Suspense>
  )
}
