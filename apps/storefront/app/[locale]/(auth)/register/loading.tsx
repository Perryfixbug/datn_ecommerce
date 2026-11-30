import { getTranslations } from "next-intl/server"

import {
  AuthFrameSkeleton,
  ShopSkeleton,
} from "@/components/shop/shop-skeletons"

// Khung chờ đăng ký trong AuthFrame: email, số điện thoại, mật khẩu, xác nhận
// mật khẩu, nút và liên kết đăng nhập.
export default async function RegisterLoading() {
  const t = await getTranslations("shop.state")
  return (
    <ShopSkeleton label={t("loading")}>
      <AuthFrameSkeleton fields={4} />
    </ShopSkeleton>
  )
}
