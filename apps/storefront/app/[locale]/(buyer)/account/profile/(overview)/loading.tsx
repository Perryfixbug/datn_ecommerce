import { Bone } from "@shared/ui/components/anha-skeleton"
import { getTranslations } from "next-intl/server"

import {
  AccountTitleSkeleton,
  ShopSkeleton,
} from "@/components/shop/shop-skeletons"

/**
 * Thân trang "Hồ sơ của tôi" (ProfileOverview); ảnh bìa do layout tài khoản
 * vẽ. Cột trái 288px: hạng thành viên, điểm, thông tin liên hệ; cột phải: bốn
 * ô thống kê đơn và danh sách đơn gần đây.
 */
export default async function ProfileLoading() {
  const t = await getTranslations("shop.state")
  return (
    <ShopSkeleton label={t("loading")}>
      <section className="mt-6">
        <AccountTitleSkeleton />
        <div className="mt-4 grid items-start gap-4 lg:grid-cols-[288px_minmax(0,1fr)]">
          <div className="rounded-lg border border-[#ddd5cb] bg-[#fbf8f3] p-4">
            <div className="grid gap-2 border-b border-[#ddd5cb] pb-3">
              {Array.from({ length: 2 }, (_, index) => (
                <div key={index} className="flex justify-between gap-3">
                  <Bone className="h-4 w-24" />
                  <Bone className="h-4 w-16" />
                </div>
              ))}
            </div>
            <Bone className="mt-3 mb-3 h-6 w-36" />
            <div className="grid gap-3">
              {Array.from({ length: 3 }, (_, index) => (
                <div
                  key={index}
                  className="flex gap-2.5 border-t border-[#ddd5cb] pt-3 first:border-t-0 first:pt-0"
                >
                  <Bone className="mt-0.5 size-4 shrink-0" />
                  <div className="grid flex-1 gap-1.5">
                    <Bone className="h-3.5 w-20" />
                    <Bone className="h-4 w-36" />
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div>
            <div className="grid gap-3 sm:grid-cols-2">
              {Array.from({ length: 4 }, (_, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between gap-3 rounded-lg bg-[#ede3d4] px-4 py-3"
                >
                  <div className="grid gap-1.5">
                    <Bone className="h-4 w-24 bg-[#d8ccbe]" />
                    <Bone className="h-8 w-10 bg-[#d8ccbe]" />
                  </div>
                  <Bone className="size-10 shrink-0 rounded-full bg-[#e3eee6]" />
                </div>
              ))}
            </div>
            <div className="mt-5 flex items-baseline justify-between gap-3 border-b border-[#ddd5cb] pb-2">
              <Bone className="h-6 w-36" />
              <Bone className="h-3.5 w-20" />
            </div>
            <ul className="mt-3 grid gap-3">
              {Array.from({ length: 2 }, (_, index) => (
                <li key={index} className="flex gap-3 p-1">
                  <Bone className="size-12 shrink-0 rounded-sm" />
                  <div className="grid flex-1 gap-1.5">
                    <Bone className="h-4 w-2/3" />
                    <Bone className="h-3 w-1/2" />
                    <Bone className="h-4 w-24" />
                    <Bone className="h-3 w-20" />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </ShopSkeleton>
  )
}
