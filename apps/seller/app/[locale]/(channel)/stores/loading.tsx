import { getTranslations } from "next-intl/server"
import { Bone } from "@shared/ui/components/anha-skeleton"

import {
  InputSkeleton,
  KpiTilesSkeleton,
  PageHeaderSkeleton,
  SegmentedSkeleton,
  SellerSkeletonPage,
} from "@/components/seller/seller-skeletons"

/**
 * Khung chờ danh sách cửa hàng: nút tạo cửa hàng, 4 ô tổng hợp, lọc 4 trạng
 * thái + tìm kiếm, thẻ từng cửa hàng (ảnh, tên + badge, ô thông tin 2 cột, các
 * nút) và khung gạch nét tạo cửa hàng mới.
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <PageHeaderSkeleton titleWidth="w-56" description actions={["primary"]} />
      <KpiTilesSkeleton count={4} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedSkeleton count={4} />
        <InputSkeleton className="sm:w-72" />
      </div>
      <div className="space-y-4">
        {Array.from({ length: 2 }, (_, index) => (
          <div key={index} className="rounded-lg bg-[#f3efe9] p-5 md:p-6">
            <div className="flex min-w-0 gap-3">
              <Bone className="size-14 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Bone className="h-6 w-48" />
                  <Bone className="h-5 w-20 rounded" />
                </div>
                <Bone className="h-4 w-40" />
                <Bone className="h-4 w-28" />
              </div>
            </div>
            <div className="mt-4 grid gap-3 rounded-lg bg-[#fbf8f3] p-4 sm:grid-cols-2">
              {Array.from({ length: 2 }, (_, cell) => (
                <div key={cell} className="space-y-1.5">
                  <Bone className="h-3 w-24" />
                  <Bone className="h-5 w-28" />
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-3">
              <Bone className="h-11 w-36 rounded-full" />
              <Bone className="h-11 w-28 rounded-full" />
              <Bone className="h-11 w-28 rounded-full" />
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-[#d8ccbe] px-6 py-10">
        <Bone className="size-11 rounded-full" />
        <Bone className="h-5 w-32" />
        <Bone className="h-4 w-64 max-w-full" />
        <Bone className="h-3 w-48" />
      </div>
    </SellerSkeletonPage>
  )
}
