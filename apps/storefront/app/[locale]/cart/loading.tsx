import { Bone } from "@shared/ui/components/anha-skeleton"
import { getTranslations } from "next-intl/server"

import {
  BackLinkSkeleton,
  CheckoutStepsSkeleton,
  PageTitleSkeleton,
  ShopSkeleton,
  SummaryCardSkeleton,
} from "@/components/shop/shop-skeletons"

/** Dòng hàng trong giỏ (CartLine): ô chọn, ảnh 72/104px, tên, giá, số lượng. */
function CartLineSkeleton() {
  return (
    <li className="flex items-start gap-3 py-4 md:gap-4">
      <Bone className="mt-8 size-4 shrink-0 rounded-sm" />
      <Bone className="size-[72px] shrink-0 rounded-sm md:size-[104px]" />
      <div className="grid min-w-0 flex-1 gap-2">
        <Bone className="h-5 w-2/3" />
        <Bone className="h-4 w-28" />
        <Bone className="h-3 w-24" />
      </div>
      <div className="grid justify-items-center gap-2">
        <Bone className="h-7 w-24 rounded-sm" />
        <Bone className="h-3.5 w-20" />
      </div>
    </li>
  )
}

/**
 * Giỏ hàng (AnhaCart) tự dựng AnhaStorefront nên khung chờ có đầu trang:
 * thanh bước, tiêu đề, cột trái các nhóm theo cửa hàng, cột phải 400px tóm
 * tắt đơn.
 */
export default async function CartLoading() {
  const t = await getTranslations("shop.state")
  return (
    <ShopSkeleton label={t("loading")} header>
      <section className="anha-shop-width space-y-6 py-8">
        <CheckoutStepsSkeleton />
        <PageTitleSkeleton className="w-44 md:w-52" />
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
          <div className="space-y-4">
            {[2, 1].map((lines, index) => (
              <section
                key={index}
                className="rounded-md bg-[#f3efe9] px-5 py-4"
              >
                <div className="flex items-center gap-3 border-b border-[#ddd5cb] pb-3">
                  <Bone className="size-4 rounded-sm" />
                  <Bone className="size-7 rounded-full" />
                  <Bone className="h-4 w-36" />
                </div>
                <ul>
                  {Array.from({ length: lines }, (_, line) => (
                    <CartLineSkeleton key={line} />
                  ))}
                </ul>
                <div className="flex justify-between gap-3 border-t border-[#ddd5cb] pt-3">
                  <Bone className="h-3 w-32" />
                  <Bone className="h-3 w-24" />
                </div>
              </section>
            ))}
          </div>
          <SummaryCardSkeleton rows={3} />
        </div>
        <BackLinkSkeleton className="w-32" />
      </section>
    </ShopSkeleton>
  )
}
