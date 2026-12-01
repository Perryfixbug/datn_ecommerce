import { getTranslations } from "next-intl/server"
import { Bone, BoneLines } from "@shared/ui/components/anha-skeleton"

import {
  CardSkeleton,
  FieldSkeleton,
  InfoRowsSkeleton,
  PageHeaderSkeleton,
  SellerSkeletonPage,
} from "@/components/seller/seller-skeletons"

/**
 * Khung chờ thông tin cửa hàng: nút Hủy + Lưu, ảnh bìa với ảnh đại diện tròn và
 * badge; form trái (thông tin cơ bản, địa chỉ lấy hàng), cột phải 320px (xác
 * minh, trạng thái hoạt động).
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <PageHeaderSkeleton
        titleWidth="w-64"
        description
        actions={["outline", "primary"]}
      />
      <div className="overflow-hidden rounded-lg bg-[#f3efe9]">
        <Bone className="h-28 w-full rounded-none md:h-36" />
        <div className="flex flex-wrap items-end gap-4 px-5 pb-5">
          <Bone className="-mt-12 size-24 shrink-0 rounded-full border-4 border-[#f3efe9]" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Bone className="h-6 w-48" />
              <Bone className="h-5 w-20 rounded" />
              <Bone className="h-5 w-20 rounded" />
            </div>
            <Bone className="h-4 w-56" />
          </div>
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <CardSkeleton>
            <div className="space-y-4">
              <FieldSkeleton />
              <FieldSkeleton textarea />
              <FieldSkeleton />
              <div className="grid gap-4 sm:grid-cols-2">
                <FieldSkeleton />
                <FieldSkeleton />
              </div>
            </div>
          </CardSkeleton>
          <CardSkeleton description>
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <FieldSkeleton />
                <FieldSkeleton />
              </div>
              <FieldSkeleton />
            </div>
          </CardSkeleton>
        </div>
        <div className="space-y-6">
          <CardSkeleton description>
            <BoneLines lines={2} />
            <Bone className="mt-3 h-9 w-32 rounded-full" />
          </CardSkeleton>
          <CardSkeleton titleWidth="w-36">
            <InfoRowsSkeleton rows={1} />
            <Bone className="mt-4 h-11 w-full rounded-full" />
          </CardSkeleton>
        </div>
      </div>
    </SellerSkeletonPage>
  )
}
