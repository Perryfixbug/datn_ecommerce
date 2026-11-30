import { getTranslations } from "next-intl/server"

import {
  AuthFrameSkeleton,
  ShopSkeleton,
} from "@/components/shop/shop-skeletons"

// Khung chờ đăng nhập trong AuthFrame (đầu trang do layout (auth) vẽ): email,
// mật khẩu, nút, liên kết quên mật khẩu và đăng ký.
export default async function LoginLoading() {
  const t = await getTranslations("shop.state")
  return (
    <ShopSkeleton label={t("loading")}>
      <AuthFrameSkeleton fields={2} footer={2} />
    </ShopSkeleton>
  )
}
