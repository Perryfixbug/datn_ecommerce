import { Bone, SkeletonRegion } from "@shared/ui/components/anha-skeleton"

import { getAdminLoadingLabel } from "@/components/admin-shell/admin-loading-label"
import {
  ChipRowBones,
  PageHeaderBones,
  PagerBones,
  TableBones,
  skeletonCard,
  skeletonWhiteCard,
} from "@/components/admin-shell/admin-skeletons"

/**
 * Khung chờ danh sách khiếu nại: tiêu đề, các tab lọc, bảng 6 cột (mã + loại,
 * người gửi, đối tượng, bằng chứng, trạng thái, ngày tạo), phân trang và cột
 * xem nhanh 400px bên phải — theo `CasesScreen`.
 */
export default async function CasesLoading() {
  return (
    <SkeletonRegion label={await getAdminLoadingLabel()} className="space-y-6">
      <PageHeaderBones responsive titleWidth="w-44" descriptionWidth="w-96" />
      <ChipRowBones widths={["w-28", "w-28", "w-24", "w-24"]} />

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-4">
          <div className={`overflow-hidden ${skeletonWhiteCard}`}>
            <TableBones
              rows={8}
              columns={[
                { width: "w-28", twoLine: true },
                { width: "w-24" },
                { width: "w-32" },
                { width: "w-6", align: "right" },
                { width: "w-20", badge: true },
                { width: "w-24" },
              ]}
            />
          </div>
          <PagerBones />
        </div>

        <aside className={`${skeletonCard} border-dashed p-6`}>
          <Bone className="mx-auto h-4 w-56 max-w-full" />
        </aside>
      </div>
    </SkeletonRegion>
  )
}
