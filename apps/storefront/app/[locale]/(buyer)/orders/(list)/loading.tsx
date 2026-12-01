import { Bone } from "@shared/ui/components/anha-skeleton"
import { getTranslations } from "next-intl/server"

import {
  BackLinkSkeleton,
  OrderCardSkeleton,
  PageTitleSkeleton,
  ShopSkeleton,
} from "@/components/shop/shop-skeletons"

/**
 * Danh sách đơn của người mua (BuyerOrders): liên kết về trang chủ, tiêu đề,
 * dải tab trạng thái có gạch chân và các thẻ đơn theo cửa hàng.
 */
export default async function OrdersLoading() {
  const t = await getTranslations("shop.state")
  return (
    <ShopSkeleton label={t("loading")}>
      <section className="anha-shop-width space-y-5 py-8">
        <BackLinkSkeleton />
        <PageTitleSkeleton />
        <div className="flex gap-1 overflow-hidden border-b border-[#ddd5cb]">
          {Array.from({ length: 7 }, (_, index) => (
            <div key={index} className="shrink-0 px-3 py-2">
              <Bone className="h-5 w-20" />
            </div>
          ))}
        </div>
        <div className="space-y-3">
          <OrderCardSkeleton lines={2} />
          <OrderCardSkeleton lines={1} />
          <OrderCardSkeleton lines={1} />
        </div>
      </section>
    </ShopSkeleton>
  )
}
