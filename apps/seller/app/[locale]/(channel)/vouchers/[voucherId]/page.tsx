import { notFound } from "next/navigation"
import { Suspense } from "react"

import { parseStoreId } from "@/components/seller/seller-helpers"
import { SellerVoucherDetail } from "@/components/seller-growth/voucher-detail"

export default async function SellerVoucherDetailPage({
  params,
}: {
  params: Promise<{ voucherId: string }>
}) {
  // ID voucher cùng định dạng chuỗi thập phân dương như ID cửa hàng.
  const voucherId = parseStoreId((await params).voucherId)
  if (!voucherId) notFound()
  return (
    <Suspense>
      <SellerVoucherDetail voucherId={voucherId} />
    </Suspense>
  )
}
