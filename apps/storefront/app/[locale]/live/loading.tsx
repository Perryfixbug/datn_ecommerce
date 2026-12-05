import { Bone } from "@shared/ui/components/anha-skeleton"
import { getTranslations } from "next-intl/server"

import { ShopSkeleton } from "@/components/shop/shop-skeletons"

/** Danh sách livestream: tiêu đề và lưới thẻ ảnh bìa 16:9. */
export default async function LiveLoading() {
  const t = await getTranslations("live.list")
  return (
    <ShopSkeleton label={t("loading")} header>
      <section className="anha-shop-width py-10">
        <Bone className="h-9 w-48" />
        <Bone className="mt-2 h-4 w-72" />
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <div
              key={index}
              className="overflow-hidden rounded-lg bg-[#f3efe9]"
            >
              <Bone className="aspect-video rounded-none" />
              <div className="grid gap-2 p-4">
                <Bone className="h-5" />
                <Bone className="h-4 w-32" />
              </div>
            </div>
          ))}
        </div>
      </section>
    </ShopSkeleton>
  )
}
