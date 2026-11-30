import { Bone } from "@shared/ui/components/anha-skeleton"
import { getTranslations } from "next-intl/server"

import {
  BackLinkSkeleton,
  ShopSkeleton,
  TitledCardSkeleton,
} from "@/components/shop/shop-skeletons"

/**
 * Chi tiết khiếu nại (SupportCaseDetail): đầu hồ sơ (loại, mã + trạng thái,
 * ngày tạo), cột trái các thẻ đối tượng/nội dung/bằng chứng, cột phải 340px
 * lịch sử xử lý.
 */
export default async function SupportCaseLoading() {
  const t = await getTranslations("shop.state")
  return (
    <ShopSkeleton label={t("loading")}>
      <section className="anha-shop-width min-h-[480px] space-y-5 py-8">
        <BackLinkSkeleton className="w-36" />
        <div className="space-y-2">
          <Bone className="h-3 w-24" />
          <div className="flex flex-wrap items-center gap-3">
            <Bone className="h-8 w-56 md:h-9" />
            <Bone className="h-5 w-20 rounded-full" />
          </div>
          <Bone className="h-3 w-48" />
        </div>
        <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
          <div className="space-y-5">
            <TitledCardSkeleton lines={3} />
            <TitledCardSkeleton lines={3} />
            <TitledCardSkeleton lines={2} />
          </div>
          <TitledCardSkeleton>
            <div className="space-y-3 border-l border-[#d8ccbe] pl-4">
              {Array.from({ length: 3 }, (_, index) => (
                <div key={index} className="grid gap-1.5">
                  <Bone className="h-4 w-32" />
                  <Bone className="h-3 w-24" />
                </div>
              ))}
            </div>
          </TitledCardSkeleton>
        </div>
      </section>
    </ShopSkeleton>
  )
}
