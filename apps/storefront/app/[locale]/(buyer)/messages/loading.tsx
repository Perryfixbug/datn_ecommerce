import { Bone } from "@shared/ui/components/anha-skeleton"
import { getTranslations } from "next-intl/server"

import {
  IconRowSkeleton,
  PageTitleSkeleton,
  ShopSkeleton,
} from "@/components/shop/shop-skeletons"

/**
 * Tin nhắn (MessagesView): khung viền cao 560px, cột hội thoại 300px (ô tìm
 * kiếm + danh sách) và vùng luồng tin nhắn đang trống bên phải.
 */
export default async function MessagesLoading() {
  const t = await getTranslations("shop.state")
  return (
    <ShopSkeleton label={t("loading")}>
      <section className="anha-shop-width space-y-4 py-8">
        <PageTitleSkeleton className="w-40 md:w-48" />
        <div className="grid min-h-[560px] overflow-hidden rounded-lg border border-[#d8ccbe] bg-[#fbf8f3] md:grid-cols-[300px_1fr]">
          <div className="flex flex-col border-[#d8ccbe] md:border-r">
            <div className="flex items-center gap-2 p-3">
              <Bone className="h-8 flex-1" />
              <Bone className="h-8 w-20" />
            </div>
            <ul className="space-y-1 px-2 pb-3">
              {Array.from({ length: 6 }, (_, index) => (
                <IconRowSkeleton
                  key={index}
                  icon="size-8"
                  meta={false}
                  className="items-center px-2 py-2.5"
                />
              ))}
            </ul>
          </div>
          <div className="hidden flex-col md:flex">
            <div className="m-auto grid justify-items-center gap-2 p-8">
              <Bone className="size-12 rounded-full" />
              <Bone className="h-4 w-40" />
              <Bone className="h-3 w-56" />
            </div>
          </div>
        </div>
      </section>
    </ShopSkeleton>
  )
}
