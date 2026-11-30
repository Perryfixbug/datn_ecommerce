import { Bone } from "@shared/ui/components/anha-skeleton"
import { getTranslations } from "next-intl/server"

import {
  ProductGridSkeleton,
  ProductSectionSkeleton,
  ReviewsSkeleton,
  ShopSkeleton,
} from "@/components/shop/shop-skeletons"

/**
 * Gian hàng công khai: đầu trang, hồ sơ cửa hàng (ảnh bìa, avatar, chỉ số),
 * sản phẩm nổi bật, cột danh mục 260px + lưới sản phẩm, rồi đánh giá.
 */
export default async function StoreLoading() {
  const t = await getTranslations("shop.state")
  return (
    <ShopSkeleton label={t("loading")} header>
      <section className="anha-shop-width pt-6">
        <div className="overflow-hidden rounded-lg bg-[#f3efe9]">
          <Bone className="h-40 rounded-none md:h-56" />
          <div className="grid gap-6 p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:p-6">
            <div className="flex items-start gap-4">
              <div className="-mt-14 size-24 shrink-0 rounded-full border-4 border-[#f3efe9] bg-[#f3efe9]">
                <Bone className="size-full rounded-full" />
              </div>
              <div className="grid flex-1 gap-2">
                <Bone className="h-7 w-48" />
                <Bone className="h-4 w-32" />
                <Bone className="mt-1 h-8 w-28 rounded-sm" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="grid gap-1.5">
                  <Bone className="h-3 w-20" />
                  <Bone className="h-4 w-14" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
      <ProductSectionSkeleton count={4} divider={false} />
      <section className="anha-shop-width mt-12 grid items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <div className="grid content-start gap-2 rounded-md bg-[#f3efe9] p-3">
          <Bone className="mx-3 mb-1 h-5 w-28" />
          {Array.from({ length: 6 }, (_, index) => (
            <Bone key={index} className="mx-3 h-5" />
          ))}
        </div>
        <div>
          <Bone className="h-9 w-48" />
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Bone className="h-3 w-14" />
            {Array.from({ length: 4 }, (_, index) => (
              <Bone key={index} className="h-8 w-24 rounded-full" />
            ))}
          </div>
          <div className="mt-5">
            <ProductGridSkeleton count={8} />
          </div>
        </div>
      </section>
      <section className="anha-shop-width mt-12">
        <ReviewsSkeleton />
      </section>
    </ShopSkeleton>
  )
}
