import { Bone } from "@shared/ui/components/anha-skeleton"
import { getTranslations } from "next-intl/server"

import {
  AccountTitleSkeleton,
  FormFieldSkeleton,
  ShopSkeleton,
} from "@/components/shop/shop-skeletons"

/**
 * Thân trang đổi mật khẩu (ChangePasswordForm), dưới ảnh bìa: cột 472px căn
 * giữa, ba trường mật khẩu và hàng liên kết quên mật khẩu + nút lưu.
 */
export default async function ChangePasswordLoading() {
  const t = await getTranslations("shop.state")
  return (
    <ShopSkeleton label={t("loading")}>
      <section className="mx-auto mt-6 w-full max-w-[472px]">
        <AccountTitleSkeleton className="mx-auto mb-6 w-64" />
        <div className="grid gap-4">
          {Array.from({ length: 3 }, (_, index) => (
            <FormFieldSkeleton key={index} />
          ))}
          <div className="flex items-center justify-between gap-3">
            <Bone className="h-3.5 w-28" />
            <Bone className="h-10 w-32 rounded-full" />
          </div>
        </div>
      </section>
    </ShopSkeleton>
  )
}
