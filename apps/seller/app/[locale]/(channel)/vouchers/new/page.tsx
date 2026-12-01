import { Suspense } from "react"

import { SellerVoucherCreate } from "@/components/seller-growth/voucher-form"

export default function SellerVoucherCreatePage() {
  return (
    <Suspense>
      <SellerVoucherCreate />
    </Suspense>
  )
}
