import { getTranslations } from "next-intl/server"
import { Bone, BoneLines } from "@shared/ui/components/anha-skeleton"

import {
  BackLinkSkeleton,
  CardSkeleton,
  PageHeaderSkeleton,
  SellerSkeletonPage,
  TableSkeleton,
} from "@/components/seller/seller-skeletons"

/**
 * Khung chờ chi tiết sản phẩm: 3 nút (xem như người mua, ẩn/hiện, sửa); thẻ
 * tổng quan gồm ảnh chính + 4 ảnh nhỏ và lưới 8 thông tin; bảng biến thể 6 cột;
 * mô tả và thông số kỹ thuật.
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <BackLinkSkeleton />
      <PageHeaderSkeleton
        titleWidth="w-56"
        actions={["outline", "outline", "primary"]}
      />
      <CardSkeleton title={false}>
        <div className="grid gap-6 md:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
          <div className="space-y-2">
            <Bone className="aspect-square w-full" />
            <div className="grid grid-cols-4 gap-2">
              {Array.from({ length: 4 }, (_, index) => (
                <Bone key={index} className="aspect-square w-full" />
              ))}
            </div>
          </div>
          <div className="space-y-4">
            <div className="flex gap-1.5">
              <Bone className="h-5 w-20 rounded" />
              <Bone className="h-5 w-24 rounded" />
            </div>
            <Bone className="h-8 w-2/3" />
            <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              {Array.from({ length: 8 }, (_, index) => (
                <div key={index} className="space-y-1.5">
                  <Bone className="h-3 w-24" />
                  <Bone className="h-4 w-36" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </CardSkeleton>
      <CardSkeleton titleWidth="w-32">
        <TableSkeleton
          columns={["text", "text", "thumb", "money", "text", "lines"]}
          rows={3}
          minWidth="min-w-[720px]"
          surface="card"
        />
      </CardSkeleton>
      <CardSkeleton titleWidth="w-28">
        <BoneLines lines={4} />
      </CardSkeleton>
      <CardSkeleton titleWidth="w-36">
        <div className="divide-y divide-[#ddd5cb]">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="grid grid-cols-[minmax(0,160px)_minmax(0,1fr)] gap-4 py-2"
            >
              <Bone className="h-4 w-24" />
              <Bone className="h-4 w-48" />
            </div>
          ))}
        </div>
      </CardSkeleton>
    </SellerSkeletonPage>
  )
}
