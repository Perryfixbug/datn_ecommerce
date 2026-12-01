import { Bone, SkeletonRegion } from "@shared/ui/components/anha-skeleton"

import { getAdminLoadingLabel } from "@/components/admin-shell/admin-loading-label"
import {
  BreadcrumbBones,
  CardBones,
  CardTitleBones,
  InfoRowsBones,
  TextBlockBones,
} from "@/components/admin-shell/admin-skeletons"

/**
 * Khung chờ hồ sơ gian hàng: breadcrumb, đầu trang có ảnh 64px + tên + nhãn
 * và hai nút duyệt/từ chối, cột trái 3 thẻ thông tin (gian hàng, thuế, chủ
 * sở hữu), cột phải 340px thẻ lịch sử xử lý — theo `StoreReview`.
 */
export default async function StoreReviewLoading() {
  return (
    <SkeletonRegion label={await getAdminLoadingLabel()} className="space-y-6">
      <BreadcrumbBones widths={["w-20", "w-36"]} />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Bone className="size-16 shrink-0" />
          <div className="grid gap-2">
            <div className="flex h-[45px] items-center gap-3">
              <Bone className="h-9 w-64 max-w-full" />
              <Bone className="h-6 w-20 rounded" />
            </div>
            <Bone className="h-4 w-56" />
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <Bone className="h-11 w-28 rounded-full" />
          <Bone className="h-11 w-32 rounded-full" />
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <CardBones>
            <CardTitleBones small width="w-40" subtitle={false} />
            <div className="mt-4">
              <InfoRowsBones rows={6} />
            </div>
            <div className="mt-3">
              <TextBlockBones lines={2} />
            </div>
          </CardBones>
          <CardBones>
            <CardTitleBones small width="w-32" subtitle={false} />
            <div className="mt-4">
              <InfoRowsBones rows={3} />
            </div>
          </CardBones>
          <CardBones>
            <CardTitleBones small width="w-36" />
            <div className="mt-4">
              <InfoRowsBones rows={2} />
            </div>
          </CardBones>
        </div>

        <aside className="space-y-5">
          <CardBones>
            <CardTitleBones small width="w-32" subtitle={false} />
            <div className="mt-4 grid gap-3">
              {Array.from({ length: 3 }, (_, index) => (
                <div key={index} className="flex gap-3">
                  <Bone className="mt-1.5 size-2 shrink-0 rounded-full" />
                  <div className="grid flex-1 gap-1.5">
                    <Bone className="h-3.5 w-32" />
                    <Bone className="h-3 w-24" />
                  </div>
                </div>
              ))}
            </div>
          </CardBones>
        </aside>
      </div>
    </SkeletonRegion>
  )
}
