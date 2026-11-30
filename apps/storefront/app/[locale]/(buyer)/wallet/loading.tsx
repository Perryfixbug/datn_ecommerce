import { Bone } from "@shared/ui/components/anha-skeleton"
import { getTranslations } from "next-intl/server"

import {
  BackLinkSkeleton,
  PageTitleSkeleton,
  ShopSkeleton,
} from "@/components/shop/shop-skeletons"

/**
 * Ví Anhà (BuyerWallet): thẻ số dư, tiêu đề lịch sử, hàng bộ lọc loại/từ
 * ngày/đến ngày và danh sách giao dịch trong khối nền kem.
 */
export default async function WalletLoading() {
  const t = await getTranslations("shop.state")
  return (
    <ShopSkeleton label={t("loading")}>
      <section className="anha-shop-width space-y-5 py-8">
        <BackLinkSkeleton />
        <PageTitleSkeleton className="w-40 md:w-48" />
        <div className="flex flex-wrap items-center gap-4 rounded-md bg-[#f3efe9] p-5">
          <Bone className="size-12 rounded-full" />
          <div className="grid min-w-0 flex-1 gap-1.5">
            <Bone className="h-3 w-24" />
            <Bone className="h-9 w-44" />
          </div>
          <Bone className="h-6 w-24 rounded-sm" />
          <Bone className="h-3 w-full max-w-md" />
        </div>
        <section className="space-y-4">
          <Bone className="h-6 w-44" />
          <div className="flex flex-wrap items-end gap-3">
            {["w-40", "w-36", "w-36"].map((width, index) => (
              <div key={index} className="grid gap-1">
                <Bone className="h-3 w-16" />
                <Bone className={`h-9 rounded-sm ${width}`} />
              </div>
            ))}
          </div>
          <ul className="divide-y divide-[#ddd5cb] rounded-md bg-[#f3efe9] px-5">
            {Array.from({ length: 5 }, (_, index) => (
              <li key={index} className="flex items-center gap-x-4 py-3">
                <div className="grid min-w-0 flex-1 gap-1.5">
                  <Bone className="h-4 w-48" />
                  <Bone className="h-3 w-32" />
                </div>
                <Bone className="h-6 w-20 rounded-sm" />
                <Bone className="h-4 w-24" />
              </li>
            ))}
          </ul>
        </section>
      </section>
    </ShopSkeleton>
  )
}
