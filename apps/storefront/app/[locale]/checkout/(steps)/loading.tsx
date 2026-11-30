import { Bone } from "@shared/ui/components/anha-skeleton"
import { getTranslations } from "next-intl/server"

import {
  CheckoutStepsSkeleton,
  OrderLineSkeleton,
  PageTitleSkeleton,
  ShopSkeleton,
  SummaryCardSkeleton,
} from "@/components/shop/shop-skeletons"

/**
 * Thanh toán (AnhaCheckout, bước mã giảm giá) tự dựng AnhaStorefront nên có
 * đầu trang: thanh bước, tiêu đề, thẻ theo cửa hàng (dòng hàng, mã giảm giá,
 * ghi chú) bên trái và tóm tắt 400px bên phải.
 */
export default async function CheckoutLoading() {
  const t = await getTranslations("shop.state")
  return (
    <ShopSkeleton label={t("loading")} header>
      <section className="anha-shop-width space-y-6 py-8">
        <CheckoutStepsSkeleton />
        <PageTitleSkeleton />
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
          <div className="space-y-4">
            {[2, 1].map((lines, index) => (
              <article
                key={index}
                className="space-y-4 rounded-md bg-[#f3efe9] p-5"
              >
                <div className="flex items-center gap-2">
                  <Bone className="size-7 rounded-full" />
                  <Bone className="h-4 w-36" />
                </div>
                <ul className="divide-y divide-[#ddd5cb] border-y border-[#ddd5cb]">
                  {Array.from({ length: lines }, (_, line) => (
                    <OrderLineSkeleton key={line} />
                  ))}
                </ul>
                <div className="flex gap-2">
                  <Bone className="h-8 flex-1 rounded-sm" />
                  <Bone className="h-8 w-20 rounded-sm" />
                </div>
                <div className="grid gap-2">
                  <Bone className="h-3.5 w-24" />
                  <Bone className="h-20 w-full rounded-sm" />
                </div>
              </article>
            ))}
          </div>
          <SummaryCardSkeleton rows={4} />
        </div>
      </section>
    </ShopSkeleton>
  )
}
