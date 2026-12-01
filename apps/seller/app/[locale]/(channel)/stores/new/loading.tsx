import { getTranslations } from "next-intl/server"
import { Bone } from "@shared/ui/components/anha-skeleton"

import {
  BackLinkSkeleton,
  CardSkeleton,
  FieldSkeleton,
  FormActionsSkeleton,
  PageHeaderSkeleton,
  SellerSkeletonPage,
} from "@/components/seller/seller-skeletons"

/**
 * Khung chờ tạo cửa hàng: link quay lại, tiêu đề + mô tả, ba thẻ (thông tin
 * cửa hàng 2 cột + mô tả + ảnh; địa chỉ tỉnh/phường + chi tiết; thuế & CCCD)
 * và hàng nút cuối form, rộng tối đa 880px.
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <div className="mx-auto w-full max-w-[880px] space-y-6">
        <BackLinkSkeleton />
        <PageHeaderSkeleton titleWidth="w-56" description />
        <CardSkeleton>
          <div className="grid gap-4 sm:grid-cols-2">
            <FieldSkeleton />
            <FieldSkeleton />
            <FieldSkeleton textarea className="sm:col-span-2" />
            <FieldSkeleton className="sm:col-span-2" />
          </div>
        </CardSkeleton>
        <CardSkeleton description>
          <div className="grid gap-4 sm:grid-cols-2">
            <FieldSkeleton />
            <FieldSkeleton />
            <FieldSkeleton className="sm:col-span-2" />
          </div>
        </CardSkeleton>
        <CardSkeleton description>
          <Bone className="h-40 w-full rounded-lg" />
        </CardSkeleton>
        <FormActionsSkeleton />
      </div>
    </SellerSkeletonPage>
  )
}
