import { getTranslations } from "next-intl/server"
import { Bone, BoneLines } from "@shared/ui/components/anha-skeleton"

import {
  BackLinkSkeleton,
  CardSkeleton,
  SellerSkeletonPage,
} from "@/components/seller/seller-skeletons"

/**
 * Khung chờ chi tiết thông báo: một thẻ gồm 2 badge, tiêu đề, thời gian gửi,
 * nội dung và nút mở đối tượng liên quan.
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <BackLinkSkeleton />
      <CardSkeleton title={false} className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Bone className="h-5 w-20 rounded" />
          <Bone className="h-5 w-16 rounded" />
        </div>
        <Bone className="h-8 w-2/3" />
        <Bone className="h-3 w-56" />
        <BoneLines lines={4} />
        <Bone className="h-11 w-36 rounded-full" />
      </CardSkeleton>
    </SellerSkeletonPage>
  )
}
