import { getTranslations } from "next-intl/server"
import { Bone } from "@shared/ui/components/anha-skeleton"

import {
  BackLinkSkeleton,
  CardSkeleton,
  FieldSkeleton,
  PageHeaderSkeleton,
  SellerSkeletonPage,
} from "@/components/seller/seller-skeletons"

/**
 * Khung chờ hồ sơ chủ cửa hàng: link quay lại, tiêu đề + mô tả, thẻ chọn loại
 * hình thuế và các trường mã số thuế, CCCD, ảnh hai mặt; nút lưu cuối trang.
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <div className="mx-auto w-full max-w-[880px] space-y-6">
        <BackLinkSkeleton />
        <PageHeaderSkeleton titleWidth="w-56" description />
        <CardSkeleton description>
          <div className="grid gap-4">
            <div className="flex flex-wrap gap-2">
              <Bone className="h-9 w-24 rounded-full" />
              <Bone className="h-9 w-32 rounded-full" />
              <Bone className="h-9 w-28 rounded-full" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <FieldSkeleton />
              <FieldSkeleton />
              <FieldSkeleton />
              <FieldSkeleton />
            </div>
          </div>
        </CardSkeleton>
        <div className="flex justify-end">
          <Bone className="h-11 w-36 rounded-full" />
        </div>
      </div>
    </SellerSkeletonPage>
  )
}
