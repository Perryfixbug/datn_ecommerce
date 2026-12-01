import { Bone } from "@shared/ui/components/anha-skeleton"
import { getTranslations } from "next-intl/server"

import {
  BackLinkSkeleton,
  OrderCardSkeleton,
  PageTitleSkeleton,
  ShopSkeleton,
  SummaryCardSkeleton,
  TitledCardSkeleton,
} from "@/components/shop/shop-skeletons"

/**
 * Chi tiết đơn theo cửa hàng (BuyerOrderDetails): tiêu đề căn giữa, thanh
 * tiến trình năm bước, cột trái thẻ đơn + địa chỉ giao, cột phải 400px tóm
 * tắt thanh toán, rồi dòng thời gian.
 */
export default async function OrderDetailLoading() {
  const t = await getTranslations("shop.state")
  return (
    <ShopSkeleton label={t("loading")}>
      <section className="anha-shop-width space-y-6 py-8">
        <BackLinkSkeleton className="w-36" />
        <PageTitleSkeleton className="mx-auto" />
        <div className="mx-auto grid max-w-[560px] grid-cols-5">
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className="grid justify-items-center gap-2">
              <Bone className="size-10 rounded-full" />
              <Bone className="h-3 w-14" />
            </div>
          ))}
        </div>
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
          <div className="space-y-3">
            <OrderCardSkeleton lines={2} details />
            <TitledCardSkeleton className="rounded-md border-0 px-5 py-4" />
          </div>
          <div className="space-y-4">
            <SummaryCardSkeleton rows={4} />
            <TitledCardSkeleton
              lines={3}
              className="rounded-md border-0 px-5 py-4"
            />
          </div>
        </div>
        <section className="space-y-4 border-t border-[#ddd5cb] pt-5">
          <Bone className="h-6 w-40" />
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="grid grid-cols-[20px_1fr] gap-x-3">
              <Bone className="mt-1 size-2.5 justify-self-center rounded-full" />
              <div className="grid gap-1.5">
                <Bone className="h-4 w-48" />
                <Bone className="h-3 w-32" />
              </div>
            </div>
          ))}
        </section>
      </section>
    </ShopSkeleton>
  )
}
