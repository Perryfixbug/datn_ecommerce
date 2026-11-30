import { Bone, SkeletonRegion } from "@shared/ui/components/anha-skeleton"

import { getAdminLoadingLabel } from "@/components/admin-shell/admin-loading-label"
import {
  CardTitleBones,
  ChipRowBones,
  InfoRowsBones,
  PageHeaderBones,
  StatTileBones,
} from "@/components/admin-shell/admin-skeletons"

/**
 * Khung chờ trang tổng quan: tiêu đề, bộ chọn kỳ, thẻ việc cần xử lý, thẻ tài
 * chính 4 chỉ số, cặp thẻ tăng trưởng/vận hành và hai bảng xếp hạng top 5 —
 * cùng lưới `max-w-[976px]` của `DashboardOverview`.
 */
const card = "rounded-lg bg-[#f3efe9] p-5"

function RankBones() {
  return (
    <div className="mt-4 grid gap-1">
      {Array.from({ length: 5 }, (_, index) => (
        <div
          key={index}
          className={`flex items-center gap-3 rounded-md px-3 py-2.5 ${index === 0 ? "bg-white" : ""}`}
        >
          <Bone className="h-4 w-4" />
          <Bone className="h-4 flex-1" />
          <Bone className="h-4 w-20" />
        </div>
      ))}
    </div>
  )
}

export default async function DashboardLoading() {
  return (
    <SkeletonRegion
      label={await getAdminLoadingLabel()}
      className="mx-auto max-w-[976px] space-y-5"
    >
      <PageHeaderBones responsive titleWidth="w-48" descriptionWidth="w-96" />

      <ChipRowBones
        framed
        height="h-8"
        widths={["w-20", "w-24", "w-24", "w-20"]}
      />

      <section className={card}>
        <CardTitleBones small width="w-44" />
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => (
            <StatTileBones
              key={index}
              valueHeight="h-8 w-12"
              className="rounded-md bg-[#f9f6f2]/70 px-4 py-3"
            />
          ))}
        </div>
      </section>

      <section className={card}>
        <CardTitleBones small width="w-36" />
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <StatTileBones key={index} className="" />
          ))}
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className={card}>
          <CardTitleBones small width="w-40" />
          <div className="mt-4">
            <InfoRowsBones rows={3} divider="divide-[#e6ded3]" />
          </div>
        </section>
        <section className={card}>
          <CardTitleBones small width="w-32" />
          <div className="mt-4">
            <InfoRowsBones rows={6} divider="divide-[#e6ded3]" />
          </div>
        </section>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {Array.from({ length: 2 }, (_, index) => (
          <section key={index} className={card}>
            <CardTitleBones small width="w-36" />
            <RankBones />
          </section>
        ))}
      </div>
    </SkeletonRegion>
  )
}
