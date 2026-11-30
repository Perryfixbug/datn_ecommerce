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
 * Khung chờ danh sách sản phẩm: tiêu đề + nút thêm, 5 tab (tất cả, đang bán,
 * hết hàng, đã ẩn, bị khóa), ô tìm kiếm và bảng 6 cột có ảnh sản phẩm.
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <PageHeaderSkeleton titleWidth="w-52" actions={["primary"]} />
      <PillsSkeleton count={5} />
      <InputSkeleton />
      <TableSkeleton
        columns={["product", "text", "money", "text", "badge", "actions"]}
        rows={6}
        minWidth="min-w-[820px]"
      />
      <PagerSkeleton />
    </SellerSkeletonPage>
  )
}
