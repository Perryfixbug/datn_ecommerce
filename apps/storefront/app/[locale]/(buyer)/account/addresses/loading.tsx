import { Bone } from "@shared/ui/components/anha-skeleton"
import { getTranslations } from "next-intl/server"

import {
  AccountTitleSkeleton,
  ShopSkeleton,
} from "@/components/shop/shop-skeletons"

/**
 * Thân trang sổ địa chỉ (AddressBook), dưới ảnh bìa: danh sách thẻ địa chỉ
 * bên trái, khung bản đồ vị trí mặc định 400px bên phải.
 */
export default async function AddressesLoading() {
  const t = await getTranslations("shop.state")
  return (
    <ShopSkeleton label={t("loading")}>
      <section className="mt-6">
        <AccountTitleSkeleton />
        <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
          <div>
            <ul className="grid gap-3">
              {Array.from({ length: 2 }, (_, index) => (
                <li key={index} className="rounded-lg bg-[#f3efe9] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <Bone className="h-5 w-56" />
                    <Bone className="h-5 w-16 rounded" />
                  </div>
                  <Bone className="mt-2 h-4 w-3/4" />
                  <div className="mt-3 flex justify-end gap-2">
                    <Bone className="h-8 w-28" />
                    <Bone className="h-8 w-16" />
                    <Bone className="h-8 w-16" />
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex justify-end">
              <Bone className="h-5 w-32" />
            </div>
          </div>
          <div className="rounded-lg border border-[#ddd5cb] bg-[#fbf8f3] p-3">
            <Bone className="mb-2 h-5 w-40" />
            <Bone className="h-[244px] w-full" />
            <Bone className="mt-2 h-3 w-48" />
          </div>
        </div>
      </section>
    </ShopSkeleton>
  )
}
