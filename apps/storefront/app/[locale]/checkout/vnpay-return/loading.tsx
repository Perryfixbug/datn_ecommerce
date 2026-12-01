import { Bone } from "@shared/ui/components/anha-skeleton"
import { getTranslations } from "next-intl/server"

import { ShopSkeleton } from "@/components/shop/shop-skeletons"

/**
 * Kết quả VNPay (VnpayReturn): cột 600px căn giữa với biểu tượng trạng thái,
 * tiêu đề, mã đơn, tổng tiền và hai nút. Cần riêng để không hiện khung của
 * bước thanh toán (nhóm `(steps)`).
 */
export default async function VnpayReturnLoading() {
  const t = await getTranslations("shop.state")
  return (
    <ShopSkeleton label={t("loading")} header>
      <section className="anha-shop-width py-12">
        <div className="mx-auto grid max-w-[600px] justify-items-center gap-3">
          <Bone className="size-14 rounded-full" />
          <Bone className="h-9 w-64" />
          <Bone className="h-4 w-80 max-w-full" />
          <Bone className="h-4 w-40" />
          <Bone className="h-4 w-36" />
          <div className="mt-2 flex flex-wrap justify-center gap-3">
            <Bone className="h-11 w-40 rounded-full" />
            <Bone className="h-11 w-36 rounded-full" />
          </div>
        </div>
      </section>
    </ShopSkeleton>
  )
}
