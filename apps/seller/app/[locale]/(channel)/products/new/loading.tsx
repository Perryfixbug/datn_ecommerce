import { getTranslations } from "next-intl/server"

import {
  ProductFormSkeleton,
  SellerSkeletonPage,
} from "@/components/seller/seller-skeletons"

/**
 * Khung chờ thêm sản phẩm: thông tin cơ bản, ảnh, thông số, bảng biến thể mới;
 * cột phải 300px gồm mức hoàn thiện và xem trước thẻ sản phẩm.
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <ProductFormSkeleton mode="create" />
    </SellerSkeletonPage>
  )
}
