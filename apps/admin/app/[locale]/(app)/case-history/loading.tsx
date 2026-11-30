import { Bone, SkeletonRegion } from "@shared/ui/components/anha-skeleton"

import { getAdminLoadingLabel } from "@/components/admin-shell/admin-loading-label"
import {
  PageHeaderBones,
  skeletonWhiteCard,
} from "@/components/admin-shell/admin-skeletons"

/**
 * Khung chờ lịch sử xử lý: tiêu đề, ô nhập mã hồ sơ kèm dòng gợi ý và nút
 * tìm, rồi khung bảng trắng (lúc đầu chỉ có lời nhắc nhập mã) — theo
 * `CaseHistoryScreen`.
 */
export default async function CaseHistoryLoading() {
  return (
    <SkeletonRegion label={await getAdminLoadingLabel()} className="space-y-6">
      <PageHeaderBones responsive titleWidth="w-52" descriptionWidth="w-96" />

      <div className="flex flex-wrap items-start gap-3">
        <div className="grid min-w-[260px] flex-1 gap-1">
          <Bone className="h-11 rounded-lg" />
          <Bone className="h-3 w-64 max-w-full" />
        </div>
        <Bone className="h-11 w-28 rounded-full" />
      </div>

      <div className={`overflow-hidden ${skeletonWhiteCard} px-4 py-10`}>
        <Bone className="mx-auto h-4 w-72 max-w-full" />
      </div>
    </SkeletonRegion>
  )
}
