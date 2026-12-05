import { SellerNotifications } from "@/components/seller-engage/seller-notifications"
import { getSelectedStoreId } from "@/lib/selected-store-server"

// Thông báo thuộc tài khoản người bán; cửa hàng đang chọn chỉ để lọc tùy chọn.
export default async function Page() {
  const storeId = await getSelectedStoreId()
  return <SellerNotifications key={storeId ?? "all"} storeId={storeId} />
}
