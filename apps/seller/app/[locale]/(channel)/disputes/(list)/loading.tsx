import { getTranslations } from "next-intl/server"
import { Bone } from "@shared/ui/components/anha-skeleton"

import {
  PageHeaderSkeleton,
  PagerSkeleton,
  PillsSkeleton,
  SellerSkeletonPage,
} from "@/components/seller/seller-skeletons"

/**
 * Khung chờ danh sách tranh chấp: lọc 3 trạng thái, mỗi thẻ có mã + badge, lưới
 * 2 cột (đơn, sản phẩm, người mua, ngày mở) và nút "Xem"; cuối là phân trang.
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <PageHeaderSkeleton titleWidth="w-56" description />
      <PillsSkeleton count={3} pillClassName="h-9 w-28" />
      <div className="space-y-3">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="rounded-lg bg-[#f3efe9] p-5 md:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Bone className="h-5 w-40" />
                  <Bone className="h-5 w-20 rounded" />
                </div>
                <div className="grid max-w-xl gap-x-6 gap-y-1.5 sm:grid-cols-2">
                  {Array.from({ length: 4 }, (_, field) => (
                    <Bone key={field} className="h-4 w-44" />
                  ))}
                </div>
              </div>
              <Bone className="h-9 w-20 rounded-full" />
            </div>
          </div>
        ))}
      </div>
      <PagerSkeleton summary />
    </SellerSkeletonPage>
  )
}
