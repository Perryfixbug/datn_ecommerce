import { Suspense } from "react"

import { SellerWallet } from "@/components/seller-growth/seller-wallet"

export default function SellerWalletPage() {
  return (
    <Suspense>
      <SellerWallet />
    </Suspense>
  )
}
