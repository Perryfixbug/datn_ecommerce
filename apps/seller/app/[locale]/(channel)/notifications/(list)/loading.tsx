import { getTranslations } from "next-intl/server"

import {
  ListCardSkeleton,
  PageHeaderSkeleton,
  PagerSkeleton,
  PillsSkeleton,
  SellerSkeletonPage,
} from "@/components/seller/seller-skeletons"

/**
 * Khung chờ thông báo: nút "Đọc tất cả", lọc Tất cả/Chưa đọc, danh sách thẻ
 * (badge loại, tiêu đề, nội dung 2 dòng, thời gian) và phân trang.
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <PageHeaderSkeleton titleWidth="w-48" description actions={["outline"]} />
      <PillsSkeleton count={2} pillClassName="h-9 w-24" />
      <div className="space-y-3">
        {Array.from({ length: 5 }, (_, index) => (
          <ListCardSkeleton key={index} lines={2} />
        ))}
      </div>
      <PagerSkeleton summary />
    </SellerSkeletonPage>
  )
}
