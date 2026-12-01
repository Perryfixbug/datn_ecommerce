import { Bone } from "@shared/ui/components/anha-skeleton"
import { getTranslations } from "next-intl/server"

import {
  BackLinkSkeleton,
  IconRowSkeleton,
  PageTitleSkeleton,
  ShopSkeleton,
} from "@/components/shop/shop-skeletons"

/**
 * Thông báo người mua (BuyerNotifications): tiêu đề + nút "Đánh dấu đã đọc",
 * hai tab Tất cả/Chưa đọc và danh sách hàng có biểu tượng tròn.
 */
export default async function NotificationsLoading() {
  const t = await getTranslations("shop.state")
  return (
    <ShopSkeleton label={t("loading")}>
      <section className="anha-shop-width min-h-[480px] space-y-5 py-8">
        <BackLinkSkeleton />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PageTitleSkeleton />
          <Bone className="h-9 w-40" />
        </div>
        <div className="flex gap-4">
          <Bone className="h-7 w-16" />
          <Bone className="h-7 w-20" />
        </div>
        <ul className="divide-y divide-[#ddd5cb] border-b border-[#ddd5cb]">
          {Array.from({ length: 6 }, (_, index) => (
            <IconRowSkeleton key={index} className="px-2 py-4" />
          ))}
        </ul>
      </section>
    </ShopSkeleton>
  )
}
