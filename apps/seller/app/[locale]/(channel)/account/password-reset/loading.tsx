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
 * Khung chờ đặt lại mật khẩu trong tài khoản: link quay lại, tiêu đề + mô tả,
 * thẻ 560px gồm email (khóa), OTP, hai ô mật khẩu mới và nút gửi.
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <div className="mx-auto w-full max-w-[560px] space-y-6">
        <BackLinkSkeleton />
        <PageHeaderSkeleton titleWidth="w-56" description />
        <CardSkeleton title={false}>
          <div className="grid gap-4">
            <FieldSkeleton />
            <FieldSkeleton />
            <FieldSkeleton />
            <FieldSkeleton />
            <Bone className="h-11 w-full rounded-full" />
          </div>
        </CardSkeleton>
      </div>
    </SellerSkeletonPage>
  )
}
