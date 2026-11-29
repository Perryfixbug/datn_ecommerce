import { notFound } from "next/navigation"
import * as admin from "@shared/api-contract/admin"

import { StoreReview } from "@/components/admin-ops/store-review"

export default async function StoreReviewPage({
  params,
}: {
  params: Promise<{ storeId: string }>
}) {
  const { storeId } = await params
  if (!admin.storesGetAdminStorePathStoreIdRegExp.test(storeId)) notFound()
  return <StoreReview storeId={storeId} />
}
