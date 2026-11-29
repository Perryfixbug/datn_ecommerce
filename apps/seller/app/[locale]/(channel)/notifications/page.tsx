import { SellerNotifications } from "@/components/seller-engage/seller-notifications"
import { parseStoreId } from "@/components/seller/seller-helpers"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

// Thông báo thuộc tài khoản người bán; `?store=` chỉ để lọc tùy chọn.
export default async function Page({
  searchParams,
}: {
  searchParams: SearchParams
}) {
  const params = await searchParams
  const storeId = parseStoreId(
    typeof params.store === "string" ? params.store : undefined
  )
  return <SellerNotifications key={storeId ?? "all"} storeId={storeId} />
}
