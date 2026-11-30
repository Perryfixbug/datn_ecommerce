import { Bone, SkeletonRegion } from "@shared/ui/components/anha-skeleton"

import { getAdminLoadingLabel } from "@/components/admin-shell/admin-loading-label"
import {
  CardBones,
  CardTitleBones,
  ChipRowBones,
  PageHeaderBones,
  StatTileBones,
  TableBones,
} from "@/components/admin-shell/admin-skeletons"

/**
 * Khung chờ trang thống kê: bộ chọn kỳ, thẻ tài chính 4 KPI, thẻ vận hành
 * (3 KPI + biểu đồ thanh theo trạng thái), thẻ tăng trưởng (cột so sánh +
 * 3 KPI) và bảng xếp hạng 3 cột — theo `AnalyticsScreen`.
 */
const figure = "rounded-lg border border-[#ece5dc] bg-[#fbf8f3] p-4"
const STATUS_BARS = ["w-4/5", "w-1/2", "w-1/4", "w-1/3"]
const GROWTH_BARS = [
  ["h-24", "h-32"],
  ["h-16", "h-28"],
]

export default async function AnalyticsLoading() {
  return (
    <SkeletonRegion label={await getAdminLoadingLabel()} className="space-y-6">
      <PageHeaderBones responsive titleWidth="w-44" descriptionWidth="w-96" />

      <ChipRowBones framed widths={["w-20", "w-24", "w-24", "w-24"]} />

      <CardBones>
        <div className="mb-4">
          <CardTitleBones width="w-32" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <StatTileBones key={index} note={index > 1} />
          ))}
        </div>
      </CardBones>

      <CardBones>
        <div className="mb-4">
          <CardTitleBones width="w-36" />
        </div>
        <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="grid content-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 3 }, (_, index) => (
              <StatTileBones key={index} note={index > 0} />
            ))}
          </div>
          <div className={figure}>
            <Bone className="mb-3 h-3 w-28" />
            <div className="grid gap-2.5">
              {STATUS_BARS.map((width, index) => (
                <div
                  key={index}
                  className="grid grid-cols-[96px_minmax(0,1fr)_48px] items-center gap-2"
                >
                  <Bone className="h-3 w-16" />
                  <div className="h-3 rounded-full bg-[#ece5dc]/60">
                    <Bone className={`h-full rounded-full ${width}`} />
                  </div>
                  <Bone className="ml-auto h-3 w-8" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </CardBones>

      <CardBones>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <CardTitleBones width="w-40" />
          <div className="flex gap-4">
            <Bone className="h-3 w-20" />
            <Bone className="h-3 w-20" />
          </div>
        </div>
        <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className={`grid grid-cols-2 gap-4 ${figure}`}>
            {GROWTH_BARS.map((bars, index) => (
              <div key={index} className="grid gap-2">
                <div className="flex h-44 items-end justify-center gap-1.5 border-b border-[#ddd5cb]">
                  {bars.map((height, bar) => (
                    <Bone
                      key={bar}
                      className={`w-12 rounded-b-none ${height}`}
                    />
                  ))}
                </div>
                <Bone className="mx-auto h-3 w-24" />
              </div>
            ))}
          </div>
          <div className="grid content-start gap-3">
            {Array.from({ length: 3 }, (_, index) => (
              <StatTileBones key={index} note />
            ))}
          </div>
        </div>
      </CardBones>

      <CardBones>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <CardTitleBones width="w-36" />
          <ChipRowBones widths={["w-24", "w-24"]} />
        </div>
        <div className="overflow-hidden rounded-lg border border-[#ece5dc] bg-white">
          <TableBones
            minWidth="min-w-[480px]"
            rows={5}
            columns={[
              { width: "w-4" },
              { width: "w-48" },
              { width: "w-24", align: "right" },
            ]}
          />
        </div>
      </CardBones>
    </SkeletonRegion>
  )
}
