import { Bone, SkeletonRegion } from "@shared/ui/components/anha-skeleton"

import { getAdminLoadingLabel } from "@/components/admin-shell/admin-loading-label"
import {
  ChipRowBones,
  InfoRowsBones,
  PageHeaderBones,
  PagerBones,
  SearchBarBones,
  TableBones,
  skeletonWhiteCard,
} from "@/components/admin-shell/admin-skeletons"

/**
 * Khung chờ quản lý tài khoản: tiêu đề, 3 tab vai trò, ô tìm kiếm + chọn
 * trạng thái, bảng 3 cột (tài khoản, email, trạng thái) và thẻ chi tiết
 * 360px bên phải cho tài khoản đầu tiên — theo `AccountManagement`.
 */
export default async function AccountsLoading() {
  return (
    <SkeletonRegion label={await getAdminLoadingLabel()} className="space-y-6">
      <PageHeaderBones titleWidth="w-60" descriptionWidth="w-96" />
      <ChipRowBones widths={["w-28", "w-28", "w-28"]} />
      <SearchBarBones select />

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <div className={`${skeletonWhiteCard} p-2`}>
            <TableBones
              minWidth="min-w-[520px]"
              rows={8}
              cellPadding="px-3 py-2.5"
              columns={[
                { width: "w-32", media: "avatar-sm", twoLine: true },
                { width: "w-40" },
                { width: "w-24", badge: true },
              ]}
            />
          </div>
          <PagerBones pill />
        </div>

        <aside className={`${skeletonWhiteCard} self-start p-5`}>
          <div className="flex items-center gap-3">
            <Bone className="size-11 shrink-0" />
            <div className="grid gap-1.5">
              <Bone className="h-5 w-36" />
              <Bone className="h-3 w-20" />
            </div>
          </div>
          <Bone className="mt-3 h-6 w-24 rounded" />
          <div className="mt-4 border-t border-[#ece5dc]">
            <InfoRowsBones rows={5} divider="divide-[#ece5dc]" />
          </div>
          <div className="mt-4 flex justify-end">
            <Bone className="h-11 w-36 rounded-full" />
          </div>
        </aside>
      </div>
    </SkeletonRegion>
  )
}
