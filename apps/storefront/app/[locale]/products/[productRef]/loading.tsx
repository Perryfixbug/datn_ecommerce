import { Bone, BoneLines } from "@shared/ui/components/anha-skeleton"
import { getTranslations } from "next-intl/server"

import {
  BackLinkSkeleton,
  ProductSectionSkeleton,
  ReviewsSkeleton,
  ShopSkeleton,
} from "@/components/shop/shop-skeletons"

/**
 * Chi tiết sản phẩm: đầu trang, liên kết quay lại, ảnh vuông 600px + ảnh nhỏ
 * bên trái, thông tin/phân loại/mua hàng bên phải (AnhaProduct), thẻ cửa
 * hàng, đánh giá và lưới sản phẩm cùng cửa hàng.
 */
export default async function ProductLoading() {
  const t = await getTranslations("shop.state")
  return (
    <ShopSkeleton label={t("loading")} header>
      <section className="anha-shop-width pt-8">
        <BackLinkSkeleton className="h-5 w-24" />
        <div className="mt-5 grid gap-10 lg:grid-cols-[600px_1fr] lg:gap-14">
          <div>
            <Bone className="aspect-square w-full rounded-lg" />
            <div className="mt-3 flex gap-3 overflow-hidden pb-1">
              {Array.from({ length: 5 }, (_, index) => (
                <Bone key={index} className="size-[76px] shrink-0 rounded" />
              ))}
            </div>
          </div>
          <div>
            <Bone className="h-4 w-48" />
            <Bone className="mt-2 h-10 w-4/5" />
            <Bone className="mt-2 h-3 w-40" />
            <Bone className="mt-2 h-4 w-32" />
            <Bone className="mt-3 h-9 w-44" />
            <Bone className="mt-4 h-4 w-24" />
            <div className="mt-2 flex flex-wrap gap-2">
              {Array.from({ length: 3 }, (_, index) => (
                <Bone key={index} className="h-9 w-24 rounded" />
              ))}
            </div>
            <Bone className="mt-3 h-4 w-28" />
            <div className="mt-5 grid gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <Bone className="h-4 w-16" />
                <Bone className="h-9 w-28 rounded" />
                <Bone className="h-11 min-w-48 flex-1 rounded-sm" />
              </div>
              <Bone className="h-11 w-full rounded-sm" />
            </div>
            <div className="mt-6 border-t border-[#ddd5cb] pt-4">
              <Bone className="h-5 w-32" />
              <BoneLines lines={4} className="mt-3" />
            </div>
          </div>
        </div>
        <div className="mt-10 grid gap-6 border-y border-[#ddd5cb] py-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div className="flex items-center gap-4">
            <Bone className="size-20 shrink-0 rounded-full" />
            <div className="grid flex-1 gap-2">
              <Bone className="h-5 w-40" />
              <Bone className="h-3 w-28" />
              <div className="mt-1 flex gap-2">
                <Bone className="h-8 w-28 rounded-sm" />
                <Bone className="h-8 w-28 rounded-sm" />
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 content-center gap-4 md:pl-8">
            {Array.from({ length: 2 }, (_, index) => (
              <div key={index} className="grid gap-1.5">
                <Bone className="h-3 w-20" />
                <Bone className="h-4 w-12" />
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="anha-shop-width mt-10">
        <ReviewsSkeleton />
      </section>
      <ProductSectionSkeleton count={4} />
    </ShopSkeleton>
  )
}
