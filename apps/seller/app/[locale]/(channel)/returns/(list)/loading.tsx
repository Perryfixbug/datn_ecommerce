import { getTranslations } from "next-intl/server"

import {
  InputSkeleton,
  PageHeaderSkeleton,
  PagerSkeleton,
  PillsSkeleton,
  SellerSkeletonPage,
  TableSkeleton,
} from "@/components/seller/seller-skeletons"

/**
 * Khung chờ trả hàng/hoàn tiền: đầu trang có mô tả, tab "Tất cả" + 7 trạng
 * thái, ô tìm kiếm toàn chiều rộng và bảng 7 cột (mã, người mua, lý do, số
 * tiền, hạn xử lý, trạng thái, thao tác).
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <PageHeaderSkeleton titleWidth="w-64" description />
      <PillsSkeleton count={8} />
      <InputSkeleton />
      <TableSkeleton
        columns={[
          "lines",
          "lines",
          "text",
          "money",
          "lines",
          "badge",
          "actions",
        ]}
        rows={6}
        minWidth="min-w-[960px]"
      />
      <PagerSkeleton />
    </SellerSkeletonPage>
  )
}
