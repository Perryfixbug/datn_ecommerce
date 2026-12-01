import { getTranslations } from "next-intl/server"
import { Bone } from "@shared/ui/components/anha-skeleton"

import {
  BackLinkSkeleton,
  CardSkeleton,
  InfoRowsSkeleton,
  PageHeaderSkeleton,
  SellerSkeletonPage,
  TimelineSkeleton,
} from "@/components/seller/seller-skeletons"

/**
 * Khung chờ chi tiết đơn: mã đơn + badge trạng thái, thẻ thao tác, rồi hai cột
 * (xl): trái gồm sản phẩm + tổng tiền và lịch sử; phải gồm người mua, thanh
 * toán, mốc thời gian.
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <BackLinkSkeleton />
      <PageHeaderSkeleton titleWidth="w-72" description actions={["badge"]} />
      <CardSkeleton titleWidth="w-28">
        <div className="flex flex-wrap gap-3">
          <Bone className="h-11 w-36 rounded-full" />
          <Bone className="h-11 w-28 rounded-full" />
        </div>
      </CardSkeleton>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <CardSkeleton titleWidth="w-32">
            <div className="divide-y divide-[#ddd5cb]">
              {Array.from({ length: 3 }, (_, index) => (
                <div
                  key={index}
                  className="flex items-start gap-3 py-3 first:pt-0"
                >
                  <Bone className="size-14 shrink-0" />
                  <div className="grid flex-1 gap-1.5">
                    <Bone className="h-4 w-3/5" />
                    <Bone className="h-3 w-1/3" />
                  </div>
                  <Bone className="h-4 w-20" />
                </div>
              ))}
            </div>
            <div className="mt-4 border-t border-[#ddd5cb] pt-4">
              <InfoRowsSkeleton rows={4} />
            </div>
          </CardSkeleton>
          <CardSkeleton titleWidth="w-28">
            <TimelineSkeleton rows={4} />
          </CardSkeleton>
        </div>
        <div className="space-y-6">
          <CardSkeleton titleWidth="w-28">
            <InfoRowsSkeleton rows={3} />
          </CardSkeleton>
          <CardSkeleton titleWidth="w-28">
            <InfoRowsSkeleton rows={3} />
          </CardSkeleton>
          <CardSkeleton titleWidth="w-32">
            <InfoRowsSkeleton rows={4} />
          </CardSkeleton>
        </div>
      </div>
    </SellerSkeletonPage>
  )
}
