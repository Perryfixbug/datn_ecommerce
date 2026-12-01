import { Bone } from "@shared/ui/components/anha-skeleton"
import { getTranslations } from "next-intl/server"

import {
  AccountTitleSkeleton,
  FormFieldSkeleton,
  ShopSkeleton,
} from "@/components/shop/shop-skeletons"

/**
 * Thân trang chỉnh sửa hồ sơ (ProfileEditSection), dưới ảnh bìa: form rộng
 * tối đa 720px gồm tên, email/số điện thoại hai cột, ghi chú và hai nút.
 */
export default async function ProfileEditLoading() {
  const t = await getTranslations("shop.state")
  return (
    <ShopSkeleton label={t("loading")}>
      <section className="mt-6">
        <AccountTitleSkeleton className="w-72" />
        <div className="mt-4 grid max-w-[720px] gap-4">
          <FormFieldSkeleton />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormFieldSkeleton />
            <FormFieldSkeleton />
          </div>
          <Bone className="h-3 w-64" />
          <div className="flex justify-end gap-2 border-t border-[#ddd5cb] pt-4">
            <Bone className="h-9 w-20 rounded-full" />
            <Bone className="h-9 w-24 rounded-full" />
          </div>
        </div>
      </section>
    </ShopSkeleton>
  )
}
