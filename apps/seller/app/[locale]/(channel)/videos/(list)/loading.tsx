import { getTranslations } from "next-intl/server"
import { Bone } from "@shared/ui/components/anha-skeleton"

import {
  CardSkeleton,
  InputSkeleton,
  PageHeaderSkeleton,
  PagerSkeleton,
  SellerSkeletonPage,
} from "@/components/seller/seller-skeletons"

/**
 * Khung chờ video ngắn: nút đăng video, thẻ danh sách có ô tìm kiếm ở góc và
 * lưới thẻ video dọc 9:12 (2 cột sm, 3 cột xl) kèm nút Sửa/Xóa.
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <PageHeaderSkeleton titleWidth="w-48" description actions={["primary"]} />
      <CardSkeleton
        description
        action={<InputSkeleton className="h-10 sm:w-64" />}
      >
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <div
              key={index}
              className="flex flex-col overflow-hidden rounded-lg bg-[#fbf8f3]"
            >
              <Bone className="aspect-[9/12] w-full rounded-none" />
              <div className="flex flex-col gap-2 p-4">
                <Bone className="h-5 w-4/5" />
                <Bone className="h-4 w-full" />
                <Bone className="h-3 w-32" />
                <div className="flex gap-2 pt-2">
                  <Bone className="h-9 w-20 rounded-full" />
                  <Bone className="h-9 w-20 rounded-full" />
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4">
          <PagerSkeleton />
        </div>
      </CardSkeleton>
    </SellerSkeletonPage>
  )
}
