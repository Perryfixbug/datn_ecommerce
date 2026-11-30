import { getTranslations } from "next-intl/server"
import { Bone } from "@shared/ui/components/anha-skeleton"

import {
  CardSkeleton,
  FieldSkeleton,
  PageHeaderSkeleton,
  SellerSkeletonPage,
} from "@/components/seller/seller-skeletons"

/**
 * Khung chờ tin nhắn: badge tỉ lệ phản hồi ở đầu trang; hộp chat cao 560px với
 * danh sách hội thoại 300px (tìm kiếm + lọc) và khung luồng tin; dưới cùng là
 * thẻ trả lời tự động.
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <PageHeaderSkeleton
        titleWidth="w-44"
        description
        actions={["badge", "badge"]}
      />
      <div className="grid min-h-[560px] overflow-hidden rounded-lg bg-[#f3efe9] md:grid-cols-[300px_1fr]">
        <div className="flex flex-col border-[#e2d8cb] md:border-r">
          <div className="flex items-center gap-2 p-3">
            <Bone className="h-9 flex-1 rounded-lg" />
            <Bone className="h-9 w-20" />
          </div>
          <div className="space-y-1 px-2 pb-3">
            {Array.from({ length: 7 }, (_, index) => (
              <div
                key={index}
                className="flex items-center gap-2.5 px-2 py-2.5"
              >
                <Bone className="size-9 shrink-0 rounded-full" />
                <div className="grid flex-1 gap-1.5">
                  <Bone className="h-4 w-28" />
                  <Bone className="h-3 w-full" />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="hidden min-w-0 flex-col items-center justify-center gap-2 bg-[#fbf8f3] p-8 md:flex">
          <Bone className="size-12 rounded-full" />
          <Bone className="h-4 w-40" />
          <Bone className="h-4 w-56" />
        </div>
      </div>
      <CardSkeleton description>
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <Bone className="size-4" />
            <Bone className="h-4 w-40" />
          </div>
          <FieldSkeleton textarea />
          <Bone className="h-11 w-28 rounded-full" />
        </div>
      </CardSkeleton>
    </SellerSkeletonPage>
  )
}
