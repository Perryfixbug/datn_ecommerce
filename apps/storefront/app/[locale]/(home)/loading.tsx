import { Bone } from "@shared/ui/components/anha-skeleton"
import { getTranslations } from "next-intl/server"

import {
  ProductGridSkeleton,
  ShopSkeleton,
} from "@/components/shop/shop-skeletons"

/**
 * Khung chờ của trang chủ khi dữ liệu đang stream từ server: giữ đúng bố cục
 * Figma (đầu trang, banner, dải tiện ích, danh mục nổi bật, lưới sản phẩm) để
 * trang không bị nhảy khi nội dung thật thay vào.
 */
export default async function HomeLoading() {
  const t = await getTranslations("shop.state")
  return (
    <ShopSkeleton label={t("loading")} header>
      <Bone className="aspect-[1440/408] max-h-[520px] min-h-[190px] w-full rounded-none" />

      <div className="anha-shop-width mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="flex items-center gap-3">
            <Bone className="size-6 shrink-0" />
            <div className="grid flex-1 gap-1.5">
              <Bone className="h-3.5 w-3/4" />
              <Bone className="h-3 w-full" />
            </div>
          </div>
        ))}
      </div>

      <div className="anha-shop-width mt-8 grid gap-6 lg:grid-cols-[350px_1fr]">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-1 lg:gap-5">
          <Bone className="aspect-[350/220]" />
          <Bone className="aspect-[350/220]" />
        </div>
        <div className="grid content-start gap-3">
          <Bone className="h-10 w-64" />
          <Bone className="aspect-[874/390]" />
        </div>
      </div>

      <section className="anha-shop-width mt-12 pb-16">
        <Bone className="mb-5 h-7 w-48" />
        <ProductGridSkeleton count={8} />
      </section>
    </ShopSkeleton>
  )
}
