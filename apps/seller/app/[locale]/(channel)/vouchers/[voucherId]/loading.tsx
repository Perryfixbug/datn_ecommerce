import { getTranslations } from "next-intl/server"
import { Bone } from "@shared/ui/components/anha-skeleton"

import {
  BackLinkSkeleton,
  CardSkeleton,
  KpiTilesSkeleton,
  PageHeaderSkeleton,
  SellerSkeletonPage,
} from "@/components/seller/seller-skeletons"

/**
 * Khung chờ chi tiết voucher: tên + badge trạng thái, mã voucher, nút kết thúc;
 * dải thông báo và thẻ thông tin 6 ô (3 cột lg).
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <BackLinkSkeleton />
      <PageHeaderSkeleton
        titleWidth="w-64"
        titleBadge
        description
        actions={["outline"]}
      />
      <Bone className="h-11 w-full rounded-lg" />
      <CardSkeleton titleWidth="w-36">
        <KpiTilesSkeleton count={6} className="sm:grid-cols-2 lg:grid-cols-3" />
      </CardSkeleton>
    </SellerSkeletonPage>
  )
}
