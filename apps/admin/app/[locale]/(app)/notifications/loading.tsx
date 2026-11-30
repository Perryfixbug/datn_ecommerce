import { Bone, SkeletonRegion } from "@shared/ui/components/anha-skeleton"

import { getAdminLoadingLabel } from "@/components/admin-shell/admin-loading-label"
import {
  ChipRowBones,
  PageHeaderBones,
} from "@/components/admin-shell/admin-skeletons"

/**
 * Khung chờ trung tâm thông báo: tiêu đề + nút đánh dấu đã đọc, hai chip
 * lọc, danh sách thông báo theo nhóm ngày (biểu tượng tròn, tiêu đề, trích
 * đoạn, thời gian) và thẻ chi tiết bên phải — theo `NotificationsCenter`.
 */
const GROUPS = [3, 4]

export default async function NotificationsLoading() {
  return (
    <SkeletonRegion
      label={await getAdminLoadingLabel()}
      className="mx-auto max-w-[976px] space-y-5"
    >
      <PageHeaderBones
        responsive
        titleWidth="w-44"
        descriptionWidth="w-80"
        actions={["w-44"]}
      />

      <ChipRowBones height="h-8" widths={["w-20", "w-24"]} />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)]">
        <section className="rounded-lg bg-[#f3efe9] p-3">
          {GROUPS.map((count, group) => (
            <div key={group}>
              <div className="px-3 pt-2 pb-1">
                <Bone className="h-3 w-20" />
              </div>
              <div className="space-y-1">
                {Array.from({ length: count }, (_, index) => (
                  <div key={index} className="flex gap-3 px-3 py-3">
                    <Bone className="size-8 shrink-0 rounded-full" />
                    <div className="grid min-w-0 flex-1 gap-1.5">
                      <Bone className="h-4 w-3/5" />
                      <Bone className="h-3 w-full" />
                      <Bone className="h-2.5 w-24" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>

        <section className="rounded-lg bg-[#f3efe9] p-5 lg:sticky lg:top-4">
          <Bone className="h-4 w-48 max-w-full" />
        </section>
      </div>
    </SkeletonRegion>
  )
}
