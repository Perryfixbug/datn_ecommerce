import { Bone } from "@shared/ui/components/anha-skeleton"
import { getTranslations } from "next-intl/server"

import {
  BackLinkSkeleton,
  PageTitleSkeleton,
  ShopSkeleton,
} from "@/components/shop/shop-skeletons"

/**
 * Danh sách khiếu nại (SupportCaseList): tiêu đề + nút tạo khiếu nại, đoạn
 * giới thiệu, hai bộ lọc và danh sách hồ sơ trong khung viền.
 */
export default async function SupportListLoading() {
  const t = await getTranslations("shop.state")
  return (
    <ShopSkeleton label={t("loading")}>
      <section className="anha-shop-width min-h-[480px] space-y-5 py-8">
        <BackLinkSkeleton className="w-32" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PageTitleSkeleton />
          <Bone className="h-9 w-36" />
        </div>
        <Bone className="h-4 w-full max-w-xl" />
        <div className="flex flex-wrap items-center gap-3">
          <Bone className="h-9 w-44" />
          <Bone className="h-9 w-44" />
        </div>
        <ul className="divide-y divide-[#ddd5cb] rounded-md border border-[#d8ccbe] bg-[#fbf8f3]">
          {Array.from({ length: 4 }, (_, index) => (
            <li
              key={index}
              className="grid gap-1 px-4 py-4 sm:grid-cols-[1fr_auto] sm:items-center"
            >
              <div className="grid gap-1.5">
                <Bone className="h-3 w-20" />
                <Bone className="h-4 w-2/3" />
                <Bone className="h-3 w-1/3" />
              </div>
              <div className="flex items-center gap-3">
                <Bone className="h-5 w-20 rounded-full" />
                <Bone className="h-3 w-24" />
              </div>
            </li>
          ))}
        </ul>
      </section>
    </ShopSkeleton>
  )
}
