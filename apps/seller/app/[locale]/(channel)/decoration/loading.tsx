import { getTranslations } from "next-intl/server"
import { Bone } from "@shared/ui/components/anha-skeleton"

import {
  InputSkeleton,
  PageHeaderSkeleton,
  SellerSkeletonPage,
} from "@/components/seller/seller-skeletons"

/**
 * Khung chờ trang trí cửa hàng: đầu trang với nút chuyển Máy tính/Điện thoại +
 * Áp dụng; cột 300px gồm 5 khối cấu hình, bên phải là khung xem trước trình duyệt.
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <PageHeaderSkeleton
        titleWidth="w-64"
        description
        actions={["segmented", "primary"]}
      />
      <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        <div className="space-y-3 self-start rounded-lg bg-[#f3efe9] p-4">
          <div className="space-y-1.5">
            <Bone className="h-6 w-28" />
            <Bone className="h-4 w-48" />
          </div>
          {Array.from({ length: 5 }, (_, index) => (
            <div
              key={index}
              className="space-y-2 rounded-lg border border-[#ddd5cb] bg-[#fbf8f3] p-3"
            >
              <Bone className="h-4 w-32" />
              <InputSkeleton className="h-10" />
            </div>
          ))}
        </div>
        <div className="rounded-lg bg-[#f3efe9] p-4">
          <div className="overflow-hidden rounded-lg bg-white">
            <div className="flex items-center gap-2 border-b border-[#ece6dd] px-3 py-2">
              <Bone className="size-2.5 rounded-full" />
              <Bone className="size-2.5 rounded-full" />
              <Bone className="size-2.5 rounded-full" />
              <Bone className="ml-2 h-5 flex-1 rounded-full" />
            </div>
            <div className="space-y-4 p-4">
              <div className="overflow-hidden rounded-lg bg-[#f6f1ea]">
                <Bone className="h-28 w-full rounded-none" />
                <div className="flex items-center gap-3 p-3">
                  <Bone className="-mt-8 size-14 rounded-full border-4 border-white" />
                  <Bone className="h-5 w-40" />
                </div>
              </div>
              <Bone className="h-9 w-full" />
              <Bone className="h-32 w-full rounded-lg" />
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {Array.from({ length: 4 }, (_, index) => (
                  <div key={index} className="space-y-2">
                    <Bone className="aspect-square w-full" />
                    <Bone className="h-3 w-3/4" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </SellerSkeletonPage>
  )
}
