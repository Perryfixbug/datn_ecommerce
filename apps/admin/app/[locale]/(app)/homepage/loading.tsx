import { Bone, SkeletonRegion } from "@shared/ui/components/anha-skeleton"

import { getAdminLoadingLabel } from "@/components/admin-shell/admin-loading-label"
import {
  CardTitleBones,
  PageHeaderBones,
  TableBones,
  skeletonCard,
} from "@/components/admin-shell/admin-skeletons"

/**
 * Khung chờ trang chủ & banner: tiêu đề + nút xem trước/xuất bản, dải trạng
 * thái bản nháp, cột trái thẻ thứ tự hiển thị (các dòng kéo thả), cột phải
 * thẻ banner, thẻ quảng cáo (bảng có ảnh thu nhỏ) và thẻ khối danh mục —
 * theo `HomepageScreen`.
 */
function SectionHeader() {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5 pb-4">
      <CardTitleBones width="w-32" />
      <Bone className="h-9 w-24 rounded-full" />
    </div>
  )
}

function MediaSectionBones() {
  return (
    <section className={`overflow-hidden ${skeletonCard}`}>
      <SectionHeader />
      <TableBones
        minWidth="min-w-[560px]"
        rows={3}
        cellPadding="px-4 py-3"
        rowClassName="border-t border-[#ddd5cb] bg-white/40"
        columns={[
          { width: "w-36", media: "thumb", twoLine: true },
          { width: "w-28" },
          { width: "w-20", badge: true },
          { width: "w-20", align: "right", hideHead: true },
        ]}
      />
    </section>
  )
}

export default async function HomepageLoading() {
  return (
    <SkeletonRegion label={await getAdminLoadingLabel()} className="space-y-6">
      <PageHeaderBones
        align="end"
        titleWidth="w-72"
        descriptionWidth="w-96"
        actions={["w-32", "w-32"]}
      />

      <Bone className="h-10 rounded-lg" />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(240px,1fr)_minmax(0,2.3fr)]">
        <aside className={`${skeletonCard} p-4`}>
          <Bone className="h-6 w-36" />
          <Bone className="mt-1.5 mb-3 h-3 w-48 max-w-full" />
          <div className="grid gap-2">
            {Array.from({ length: 6 }, (_, index) => (
              <div
                key={index}
                className="flex items-center gap-2 rounded-lg border border-[#ddd5cb] bg-white px-2 py-2"
              >
                <Bone className="size-4 shrink-0" />
                <div className="grid min-w-0 flex-1 gap-1">
                  <Bone className="h-3.5 w-3/4" />
                  <Bone className="h-3 w-1/2" />
                </div>
                <Bone className="h-5 w-9 shrink-0 rounded-full" />
              </div>
            ))}
          </div>
        </aside>

        <div className="grid gap-5">
          <MediaSectionBones />
          <MediaSectionBones />
          <section className={`overflow-hidden ${skeletonCard}`}>
            <SectionHeader />
            <div className="grid gap-3 px-5 pb-5">
              {Array.from({ length: 2 }, (_, index) => (
                <div
                  key={index}
                  className="grid gap-3 rounded-lg border border-[#ddd5cb] bg-[#fbf8f3] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Bone className="h-4 w-40" />
                      <Bone className="h-5 w-16 rounded-md" />
                    </div>
                    <div className="flex gap-3">
                      <Bone className="h-3 w-24" />
                      <Bone className="h-3 w-10" />
                      <Bone className="h-3 w-10" />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {["w-20", "w-24", "w-16", "w-28"].map((width) => (
                      <Bone
                        key={width}
                        className={`h-6 rounded-full ${width}`}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </SkeletonRegion>
  )
}
