import { getTranslations } from "next-intl/server"
import { Bone, BoneLines } from "@shared/ui/components/anha-skeleton"

import {
  BackLinkSkeleton,
  CardSkeleton,
  FieldSkeleton,
  PageHeaderSkeleton,
  SellerSkeletonPage,
  TimelineSkeleton,
} from "@/components/seller/seller-skeletons"

/**
 * Khung chờ chi tiết tranh chấp: tiêu đề + badge, cột trái (đối tượng, kết quả,
 * bằng chứng) và cột phải 360px (form bổ sung bằng chứng, lịch sử).
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <BackLinkSkeleton />
      <PageHeaderSkeleton titleWidth="w-60" titleBadge description />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <CardSkeleton titleWidth="w-36">
            <div className="grid gap-3 sm:grid-cols-2">
              {Array.from({ length: 3 }, (_, index) => (
                <div key={index} className="space-y-1.5">
                  <Bone className="h-3 w-20" />
                  <Bone className="h-4 w-40" />
                </div>
              ))}
            </div>
            <div className="mt-4 space-y-2 rounded-lg bg-[#fbf8f3] p-4">
              <Bone className="h-4 w-32" />
              <BoneLines lines={2} />
            </div>
          </CardSkeleton>
          <CardSkeleton titleWidth="w-32">
            <BoneLines lines={2} />
          </CardSkeleton>
          <CardSkeleton titleWidth="w-36">
            <div className="space-y-3">
              {Array.from({ length: 2 }, (_, index) => (
                <div
                  key={index}
                  className="space-y-2 rounded-lg bg-[#fbf8f3] p-4"
                >
                  <Bone className="h-4 w-40" />
                  <BoneLines lines={2} />
                </div>
              ))}
            </div>
          </CardSkeleton>
        </div>
        <div className="space-y-6">
          <CardSkeleton description>
            <div className="space-y-4">
              <FieldSkeleton textarea />
              <FieldSkeleton textarea />
              <Bone className="h-11 w-36 rounded-full" />
            </div>
          </CardSkeleton>
          <CardSkeleton titleWidth="w-28">
            <TimelineSkeleton rows={3} />
          </CardSkeleton>
        </div>
      </div>
    </SellerSkeletonPage>
  )
}
