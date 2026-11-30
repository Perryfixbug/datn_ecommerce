import { getTranslations } from "next-intl/server"
import { Bone, BoneLines } from "@shared/ui/components/anha-skeleton"

import {
  CardSkeleton,
  KpiTilesSkeleton,
  PageHeaderSkeleton,
  PagerSkeleton,
  PillsSkeleton,
  SellerSkeletonPage,
} from "@/components/seller/seller-skeletons"

/**
 * Khung chờ đánh giá: thẻ tổng quan (3 ô số liệu + 5 thanh phân bố sao), thẻ
 * bộ lọc (loại + 3 ô chọn) và danh sách đánh giá có nút phản hồi.
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <PageHeaderSkeleton titleWidth="w-48" description />
      <CardSkeleton titleWidth="w-36">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <KpiTilesSkeleton
            count={3}
            className="sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3"
          />
          <div className="space-y-2">
            {Array.from({ length: 5 }, (_, index) => (
              <div
                key={index}
                className="grid grid-cols-[56px_1fr_40px] items-center gap-3"
              >
                <Bone className="h-4 w-12" />
                <Bone className="h-2 w-full rounded-full" />
                <Bone className="ml-auto h-4 w-6" />
              </div>
            ))}
          </div>
        </div>
      </CardSkeleton>
      <CardSkeleton title={false}>
        <div className="flex flex-wrap items-end gap-4">
          <PillsSkeleton count={3} pillClassName="h-9 w-24" />
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="min-w-40 space-y-1.5">
              <Bone className="h-4 w-20" />
              <Bone className="h-9 w-40 rounded-lg" />
            </div>
          ))}
        </div>
      </CardSkeleton>
      <div className="space-y-4">
        {Array.from({ length: 3 }, (_, index) => (
          <div
            key={index}
            className="space-y-3 rounded-lg bg-[#f3efe9] p-5 md:p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1.5">
                <Bone className="h-5 w-56" />
                <Bone className="h-3 w-40" />
              </div>
              <Bone className="h-4 w-24" />
            </div>
            <BoneLines lines={2} />
            <Bone className="h-9 w-28 rounded-full" />
          </div>
        ))}
      </div>
      <PagerSkeleton summary />
    </SellerSkeletonPage>
  )
}
