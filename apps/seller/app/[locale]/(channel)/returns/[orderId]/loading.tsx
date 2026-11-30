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
 * Khung chờ chi tiết trả hàng: mã yêu cầu + badge + nút "Xem đơn", thẻ thao
 * tác, rồi hai cột (xl): trái gồm yêu cầu (thông tin + ảnh bằng chứng) và lịch
 * sử; phải gồm các hạn xử lý và hoàn tiền.
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <BackLinkSkeleton />
      <PageHeaderSkeleton
        titleWidth="w-72"
        description
        actions={["badge", "small"]}
      />
      <CardSkeleton titleWidth="w-28">
        <div className="flex flex-wrap gap-3">
          <Bone className="h-11 w-36 rounded-full" />
          <Bone className="h-11 w-32 rounded-full" />
        </div>
      </CardSkeleton>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <CardSkeleton titleWidth="w-36">
            <InfoRowsSkeleton rows={5} />
            <div className="mt-4 flex flex-wrap gap-2">
              {Array.from({ length: 3 }, (_, index) => (
                <Bone key={index} className="size-20" />
              ))}
            </div>
          </CardSkeleton>
          <CardSkeleton titleWidth="w-28">
            <TimelineSkeleton rows={3} />
          </CardSkeleton>
        </div>
        <div className="space-y-6">
          <CardSkeleton titleWidth="w-32">
            <InfoRowsSkeleton rows={3} />
          </CardSkeleton>
          <CardSkeleton titleWidth="w-28">
            <InfoRowsSkeleton rows={3} />
          </CardSkeleton>
        </div>
      </div>
    </SellerSkeletonPage>
  )
}
