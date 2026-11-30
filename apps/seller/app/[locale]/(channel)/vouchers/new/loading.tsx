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
 * Khung chờ tạo voucher: cảnh báo không sửa sau khi tạo; thẻ thông tin cơ bản
 * (2 trường), mức giảm (chọn loại + 3 trường), giới hạn (3 trường) và nút lưu.
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <BackLinkSkeleton />
      <PageHeaderSkeleton titleWidth="w-56" description />
      <Bone className="h-11 w-full rounded-lg" />
      <CardSkeleton titleWidth="w-36">
        <div className="grid gap-4 md:grid-cols-2">
          <FieldSkeleton />
          <FieldSkeleton />
        </div>
      </CardSkeleton>
      <CardSkeleton titleWidth="w-28">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5 md:col-span-2">
            <Bone className="h-4 w-28" />
            <div className="flex flex-wrap gap-3">
              <Bone className="h-10 w-40 rounded-lg" />
              <Bone className="h-10 w-40 rounded-lg" />
            </div>
          </div>
          <FieldSkeleton />
          <FieldSkeleton />
          <FieldSkeleton />
        </div>
      </CardSkeleton>
      <CardSkeleton titleWidth="w-28">
        <div className="grid gap-4 md:grid-cols-3">
          <FieldSkeleton />
          <FieldSkeleton />
          <FieldSkeleton />
        </div>
      </CardSkeleton>
      <FormActionsSkeleton />
    </SellerSkeletonPage>
  )
}
