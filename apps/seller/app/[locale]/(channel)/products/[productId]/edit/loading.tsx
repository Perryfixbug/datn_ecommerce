import { getTranslations } from "next-intl/server"

import {
  ProductFormSkeleton,
  SellerSkeletonPage,
} from "@/components/seller/seller-skeletons"

/**
 * Khung chờ sửa sản phẩm: form hai cột như tạo mới, nhưng thẻ biến thể là bảng
 * quản lý biến thể đã lưu (có mô tả, không có ô nhập tên nhóm).
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <ProductFormSkeleton mode="edit" />
    </SellerSkeletonPage>
  )
}
