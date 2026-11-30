import { getTranslations } from "next-intl/server"
import { Bone } from "@shared/ui/components/anha-skeleton"

import {
  CardSkeleton,
  FinanceCardSkeleton,
  GrowthCardSkeleton,
  OperationsCardSkeleton,
  PageHeaderSkeleton,
  PeriodPickerSkeleton,
  SellerSkeletonPage,
  TableSkeleton,
  TopProductsCardSkeleton,
} from "@/components/seller/seller-skeletons"

/**
 * Khung chờ trang tổng quan (S-045): lời chào + nút xuất file, bộ chọn kỳ, việc
 * cần làm (5 ô), tài chính, vận hành, tăng trưởng + top sản phẩm, đơn gần đây.
 * Đặt trong (channel) nên header và thanh điều hướng người bán vẫn giữ nguyên.
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <PageHeaderSkeleton titleWidth="w-80" actions={["outline"]} />
      <PeriodPickerSkeleton />
      <CardSkeleton action={<Bone className="h-3 w-24" />}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }, (_, index) => (
            <div
              key={index}
              className="flex items-center gap-3 rounded-lg bg-[#fbf8f3] p-3"
            >
              <Bone className="size-10 shrink-0 rounded-full" />
              <div className="grid flex-1 gap-1.5">
                <Bone className="h-6 w-10" />
                <Bone className="h-3 w-20" />
              </div>
            </div>
          ))}
        </div>
      </CardSkeleton>
      <FinanceCardSkeleton />
      <OperationsCardSkeleton />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <GrowthCardSkeleton />
        <TopProductsCardSkeleton />
      </div>
      <CardSkeleton action={<Bone className="h-4 w-20" />}>
        <TableSkeleton
          columns={["text", "lines", "lines", "money", "badge", "text"]}
          rows={5}
          minWidth="min-w-[720px]"
          surface="card"
        />
      </CardSkeleton>
    </SellerSkeletonPage>
  )
}
