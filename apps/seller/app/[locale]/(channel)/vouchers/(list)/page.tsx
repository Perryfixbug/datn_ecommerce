import { Suspense } from "react"

import { SellerVoucherList } from "@/components/seller-growth/voucher-list"

export default function SellerVouchersPage() {
  return (
    <Suspense>
      <SellerVoucherList />
    </Suspense>
  )
}
