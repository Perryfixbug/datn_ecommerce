import { getTranslations } from "next-intl/server"

import {
  SellerSkeletonPage,
  VideoFormSkeleton,
} from "@/components/seller/seller-skeletons"

/** Khung chờ đăng video mới: form nội dung + xem trước, chọn sản phẩm, nút đăng. */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <VideoFormSkeleton />
    </SellerSkeletonPage>
  )
}
