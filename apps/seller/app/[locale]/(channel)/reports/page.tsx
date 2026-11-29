import { Suspense } from "react"

import { SellerReports } from "@/components/seller-growth/seller-reports"

export default function SellerReportsPage() {
  return (
    <Suspense>
      <SellerReports />
    </Suspense>
  )
}
