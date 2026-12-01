import { Bone } from "@shared/ui/components/anha-skeleton"
import { getTranslations } from "next-intl/server"

import {
  AccountTitleSkeleton,
  FormFieldSkeleton,
  ShopSkeleton,
} from "@/components/shop/shop-skeletons"

/**
 * Thân trang đặt lại mật khẩu trong tài khoản (AccountPasswordReset), dưới
 * ảnh bìa: cột 880px, bốn trường xếp hai cột trên màn hình vừa, nút 416px.
 */
export default async function AccountPasswordResetLoading() {
  const t = await getTranslations("shop.state")
  return (
    <ShopSkeleton label={t("loading")}>
      <section className="mx-auto mt-6 w-full max-w-[880px]">
        <AccountTitleSkeleton className="mx-auto mb-5 w-72" />
        <div className="grid gap-4">
          <div className="grid gap-4 md:grid-flow-col md:grid-cols-2 md:grid-rows-2 md:gap-x-5">
            {Array.from({ length: 4 }, (_, index) => (
              <FormFieldSkeleton key={index} />
            ))}
          </div>
          <Bone className="mx-auto mt-1 h-11 w-full max-w-[416px] rounded-full" />
          <Bone className="mx-auto mt-1 h-3.5 w-32" />
        </div>
      </section>
    </ShopSkeleton>
  )
}
