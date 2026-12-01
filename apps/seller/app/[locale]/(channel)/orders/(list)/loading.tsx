import { getTranslations } from "next-intl/server"
import { Bone } from "@shared/ui/components/anha-skeleton"

import {
  InputSkeleton,
  PageHeaderSkeleton,
  PagerSkeleton,
  PillsSkeleton,
  SellerSkeletonPage,
  TableSkeleton,
} from "@/components/seller/seller-skeletons"

/**
 * Khung chờ danh sách đơn: nút xuất file, tab "Tất cả" + 8 trạng thái, dải lọc
 * (tìm kiếm, từ ngày, đến ngày, thanh toán, Áp dụng) và bảng 6 cột.
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <PageHeaderSkeleton titleWidth="w-56" actions={["outline"]} />
      <PillsSkeleton count={9} />
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto_190px_auto]">
        <InputSkeleton />
        {Array.from({ length: 2 }, (_, index) => (
          <div key={index} className="flex items-center gap-2">
            <Bone className="h-4 w-12" />
            <Bone className="h-11 w-36 rounded-lg" />
          </div>
        ))}
        <InputSkeleton />
        <Bone className="h-11 w-24 rounded-full" />
      </div>
      <TableSkeleton
        columns={["lines", "product", "lines", "money", "badge", "actions"]}
        rows={6}
        minWidth="min-w-[900px]"
      />
      <PagerSkeleton />
    </SellerSkeletonPage>
  )
}
