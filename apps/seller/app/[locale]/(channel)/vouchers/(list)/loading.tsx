import { getTranslations } from "next-intl/server"
import { Bone } from "@shared/ui/components/anha-skeleton"

import {
  CardSkeleton,
  InputSkeleton,
  PageHeaderSkeleton,
  PagerSkeleton,
  PillsSkeleton,
  SellerSkeletonPage,
  TableSkeleton,
} from "@/components/seller/seller-skeletons"

/**
 * Khung chờ voucher: nút tạo voucher, dải thông báo không sửa được, thẻ gồm lọc
 * "Tất cả" + 4 trạng thái và tìm kiếm, bảng 7 cột, phân trang.
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <PageHeaderSkeleton titleWidth="w-44" description actions={["primary"]} />
      <Bone className="h-11 w-full rounded-lg" />
      <CardSkeleton title={false}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <PillsSkeleton count={5} pillClassName="h-8 w-28" />
          <InputSkeleton className="h-10 sm:w-64" />
        </div>
        <TableSkeleton
          columns={["lines", "text", "money", "text", "lines", "badge", "text"]}
          rows={5}
          minWidth="min-w-[860px]"
          surface="card"
        />
        <div className="mt-4">
          <PagerSkeleton />
        </div>
      </CardSkeleton>
    </SellerSkeletonPage>
  )
}
