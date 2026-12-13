import { SkeletonRegion } from "@shared/ui/components/anha-skeleton"

import { getAdminLoadingLabel } from "@/components/admin-shell/admin-loading-label"
import {
  PageHeaderBones,
  PagerBones,
  SearchBarBones,
  TableBones,
  skeletonWhiteCard,
} from "@/components/admin-shell/admin-skeletons"

/**
 * Khung chờ giả lập giao hàng: tiêu đề, ô tìm mã đơn, bảng 7 cột (đơn hàng,
 * gian hàng, người nhận, bàn giao, tự giao lúc, tổng tiền, thao tác) và thanh
 * phân trang — theo `DeliverySimulation`.
 */
export default async function DeliverySimulationLoading() {
  return (
    <SkeletonRegion label={await getAdminLoadingLabel()} className="space-y-6">
      <PageHeaderBones titleWidth="w-56" descriptionWidth="w-96" />
      <SearchBarBones />
      <div className={skeletonWhiteCard}>
        <TableBones
          minWidth="min-w-[880px]"
          rows={8}
          columns={[
            { width: "w-24", twoLine: true },
            { width: "w-28" },
            { width: "w-24" },
            { width: "w-24" },
            { width: "w-24" },
            { width: "w-20" },
            { width: "w-16", align: "right", hideHead: true },
          ]}
        />
      </div>
      <PagerBones pill />
    </SkeletonRegion>
  )
}
