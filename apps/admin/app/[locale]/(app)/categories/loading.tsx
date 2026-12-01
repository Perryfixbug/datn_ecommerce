import { Bone, SkeletonRegion } from "@shared/ui/components/anha-skeleton"

import { getAdminLoadingLabel } from "@/components/admin-shell/admin-loading-label"
import {
  CardBones,
  CardTitleBones,
  EmptyHintBones,
  PageHeaderBones,
} from "@/components/admin-shell/admin-skeletons"

/**
 * Khung chờ danh mục sàn: tiêu đề + nút thêm, thẻ cây danh mục (tiêu đề, ô
 * tìm 224px, các dòng cha/con thụt lề) và thẻ trình chỉnh sửa bên phải đang
 * ở trạng thái gợi ý chọn danh mục — theo `CategoryScreen`.
 */
const TREE_ROWS = [0, 1, 1, 1, 0, 1, 1, 0, 1, 0]

export default async function CategoriesLoading() {
  return (
    <SkeletonRegion label={await getAdminLoadingLabel()} className="space-y-6">
      <PageHeaderBones
        align="end"
        titleWidth="w-52"
        descriptionWidth="w-96"
        actions={["w-40"]}
      />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(320px,2fr)]">
        <CardBones>
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <CardTitleBones width="w-36" />
            <Bone className="h-10 w-full rounded-lg sm:w-56" />
          </div>
          <div className="grid gap-0.5">
            {TREE_ROWS.map((depth, index) => (
              <div
                key={index}
                className="flex min-h-10 items-center gap-2 pr-2"
                style={{ paddingLeft: `${depth * 20 + 4}px` }}
              >
                <Bone className="size-5 shrink-0" />
                <Bone
                  className={`h-4 ${depth ? "w-36" : "w-48"} max-w-full flex-none`}
                />
                {depth === 0 && <Bone className="ml-auto h-3 w-14" />}
                <Bone
                  className={`size-5 shrink-0 ${depth === 0 ? "ml-1" : "ml-auto"}`}
                />
              </div>
            ))}
          </div>
        </CardBones>

        <CardBones>
          <EmptyHintBones />
        </CardBones>
      </div>
    </SkeletonRegion>
  )
}
