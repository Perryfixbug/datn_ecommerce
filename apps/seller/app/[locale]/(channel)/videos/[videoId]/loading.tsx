import { getTranslations } from "next-intl/server"

import {
  SellerSkeletonPage,
  VideoFormSkeleton,
} from "@/components/seller/seller-skeletons"

/** Khung chờ sửa video: như form đăng mới, thêm nút Xóa ở đầu trang. */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <VideoFormSkeleton edit />
    </SellerSkeletonPage>
  )
}
