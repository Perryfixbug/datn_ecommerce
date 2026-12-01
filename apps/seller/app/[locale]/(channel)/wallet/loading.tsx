import { getTranslations } from "next-intl/server"
import { Bone } from "@shared/ui/components/anha-skeleton"

import {
  CardSkeleton,
  PageHeaderSkeleton,
  PagerSkeleton,
  PillsSkeleton,
  SellerSkeletonPage,
  TableSkeleton,
} from "@/components/seller/seller-skeletons"

/**
 * Khung chờ ví người bán: badge trạng thái ví, khối số dư (biểu tượng ví, số dư
 * khả dụng, tiền tạm giữ) và lịch sử giao dịch với lọc phạm vi + khoảng ngày,
 * bảng 6 cột.
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <PageHeaderSkeleton titleWidth="w-48" description actions={["badge"]} />
      <div className="flex flex-wrap items-center gap-6 rounded-lg bg-[#f3efe9] p-6">
        <Bone className="size-20 shrink-0 rounded-2xl" />
        <div className="min-w-0 flex-1 space-y-3">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Bone className="h-4 w-28" />
              <Bone className="h-9 w-48" />
            </div>
            <div className="space-y-1.5">
              <Bone className="h-4 w-24" />
              <Bone className="h-7 w-36" />
              <Bone className="h-3 w-48" />
            </div>
          </div>
          <Bone className="h-3 w-64 max-w-full" />
        </div>
      </div>
      <CardSkeleton titleWidth="w-44" description>
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <PillsSkeleton count={2} pillClassName="h-8 w-28" />
          {Array.from({ length: 2 }, (_, index) => (
            <div key={index} className="space-y-1">
              <Bone className="h-3 w-12" />
              <Bone className="h-9 w-36 rounded-lg" />
            </div>
          ))}
        </div>
        <TableSkeleton
          columns={["text", "badge", "lines", "money", "badge", "text"]}
          rows={6}
          minWidth="min-w-[760px]"
          surface="card"
        />
        <div className="mt-4">
          <PagerSkeleton />
        </div>
      </CardSkeleton>
    </SellerSkeletonPage>
  )
}
