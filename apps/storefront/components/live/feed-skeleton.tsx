import { Bone } from "@shared/ui/components/anha-skeleton"
import { getTranslations } from "next-intl/server"

import { ShopSkeleton } from "@/components/shop/shop-skeletons"

/** Khung chờ feed: trình phát 16:9, cột nút chuyển, khung bình luận và sản phẩm. */
export async function FeedSkeleton() {
  const t = await getTranslations("live.feed")
  return (
    <ShopSkeleton label={t("loading")} header>
      <section className="anha-shop-width grid gap-5 py-8 lg:grid-cols-[minmax(0,1fr)_40px_380px]">
        <div className="grid content-start gap-3">
          <Bone className="aspect-video rounded-lg" />
          <Bone className="h-7 w-2/3" />
          <Bone className="h-5 w-40" />
        </div>
        <div className="hidden gap-3 self-center lg:grid">
          <Bone className="size-10 rounded-full" />
          <Bone className="size-10 rounded-full" />
        </div>
        <div className="grid content-start gap-5">
          <Bone className="h-[340px] rounded-lg" />
          <Bone className="h-24 rounded-lg" />
        </div>
      </section>
    </ShopSkeleton>
  )
}
