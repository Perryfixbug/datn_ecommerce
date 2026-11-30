import { SkeletonRegion } from "@shared/ui/components/anha-skeleton"

import { getAdminLoadingLabel } from "@/components/admin-shell/admin-loading-label"
import {
  ChipRowBones,
  PageHeaderBones,
  PagerBones,
  SearchBarBones,
  TableBones,
  skeletonWhiteCard,
} from "@/components/admin-shell/admin-skeletons"

/**
 * Khung chờ danh sách gian hàng: tiêu đề, 5 tab trạng thái, ô tìm kiếm, bảng
 * 6 cột (gian hàng + ảnh, người bán, tỉnh, ngày tạo, trạng thái, hành động)
 * và thanh phân trang — theo `StoreList`.
 */
export default async function StoresLoading() {
  return (
    <SkeletonRegion label={await getAdminLoadingLabel()} className="space-y-6">
      <PageHeaderBones titleWidth="w-44" descriptionWidth="w-96" />
      <ChipRowBones widths={["w-20", "w-28", "w-32", "w-28", "w-24"]} />
      <SearchBarBones />
      <div className={skeletonWhiteCard}>
        <TableBones
          minWidth="min-w-[760px]"
          rows={8}
          columns={[
            { width: "w-36", media: "avatar", twoLine: true },
            { width: "w-28" },
            { width: "w-20" },
            { width: "w-20" },
            { width: "w-20", badge: true },
            { width: "w-16", align: "right", hideHead: true },
          ]}
        />
      </div>
      <PagerBones pill />
    </SkeletonRegion>
  )
}
