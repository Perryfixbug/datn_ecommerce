import { Bone, SkeletonRegion } from "@shared/ui/components/anha-skeleton"

import { getAdminLoadingLabel } from "@/components/admin-shell/admin-loading-label"
import {
  BreadcrumbBones,
  CardBones,
  CardTitleBones,
  StatTileBones,
  TextBlockBones,
} from "@/components/admin-shell/admin-skeletons"

/**
 * Khung chờ chi tiết khiếu nại: breadcrumb, tiêu đề kèm nhãn trạng thái và
 * nút xem lịch sử, 4 ô thông tin (đơn, gian hàng, sản phẩm, người xử lý),
 * cặp thẻ nội dung/bằng chứng và dòng thời gian, thẻ quyết định — theo
 * `CaseDetailScreen`.
 */
export default async function CaseDetailLoading() {
  return (
    <SkeletonRegion label={await getAdminLoadingLabel()} className="space-y-6">
      <BreadcrumbBones widths={["w-20", "w-24", "w-32"]} />

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="grid min-w-0 gap-2">
          <div className="flex h-[35px] items-center gap-3 md:h-[45px]">
            <Bone className="h-7 w-72 max-w-full md:h-9" />
            <Bone className="h-6 w-20 rounded-full" />
          </div>
          <Bone className="h-4 w-64" />
        </div>
        <Bone className="h-11 w-40 rounded-full" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <StatTileBones
            key={index}
            className="rounded-lg border border-[#ddd5cb] bg-[#f3efe9] px-4 py-3"
          />
        ))}
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <CardBones>
          <div className="mb-3 flex items-center gap-3">
            <Bone className="size-9 shrink-0 rounded-full" />
            <div className="grid gap-1.5">
              <Bone className="h-4 w-32" />
              <Bone className="h-3 w-40" />
            </div>
          </div>
          <TextBlockBones lines={3} />
          <Bone className="mt-4 mb-1.5 h-4 w-32" />
          <div className="grid grid-cols-3 gap-2">
            {Array.from({ length: 3 }, (_, index) => (
              <Bone key={index} className="aspect-square" />
            ))}
          </div>
        </CardBones>

        <CardBones>
          <div className="mb-4">
            <CardTitleBones width="w-36" subtitle={false} />
          </div>
          <div className="grid gap-4">
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index} className="flex gap-3">
                <Bone className="mt-1 size-2.5 shrink-0 rounded-full" />
                <div className="grid flex-1 gap-1.5">
                  <Bone className="h-3.5 w-40" />
                  <Bone className="h-3 w-28" />
                </div>
              </div>
            ))}
          </div>
        </CardBones>
      </div>

      <CardBones>
        <div className="mb-4">
          <CardTitleBones width="w-48" />
        </div>
        <div className="grid gap-4">
          <div className="flex flex-wrap gap-2">
            <Bone className="h-9 w-32 rounded-full" />
            <Bone className="h-9 w-32 rounded-full" />
          </div>
          <Bone className="h-24 rounded-lg" />
          <Bone className="h-11 w-40 justify-self-end rounded-full" />
        </div>
      </CardBones>
    </SkeletonRegion>
  )
}
