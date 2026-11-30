import { getTranslations } from "next-intl/server"

import {
  FinanceCardSkeleton,
  GrowthCardSkeleton,
  OperationsCardSkeleton,
  PageHeaderSkeleton,
  PeriodPickerSkeleton,
  SellerSkeletonPage,
  TopProductsCardSkeleton,
} from "@/components/seller/seller-skeletons"

/**
 * Khung chờ báo cáo: đầu trang có mô tả + nút xuất, bộ chọn kỳ, tài chính chi
 * tiết (4 ô), vận hành, tăng trưởng kèm tổng và top sản phẩm xếp dọc.
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <PageHeaderSkeleton titleWidth="w-48" description actions={["outline"]} />
      <PeriodPickerSkeleton />
      <FinanceCardSkeleton detailed />
      <OperationsCardSkeleton />
      <GrowthCardSkeleton totals />
      <TopProductsCardSkeleton />
    </SellerSkeletonPage>
  )
}
