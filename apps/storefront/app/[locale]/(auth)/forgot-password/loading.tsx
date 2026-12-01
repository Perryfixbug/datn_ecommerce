import { getTranslations } from "next-intl/server"

import {
  AuthFrameSkeleton,
  ShopSkeleton,
} from "@/components/shop/shop-skeletons"

// Khung chờ quên mật khẩu trong AuthFrame: tiêu đề kèm phụ đề, email, OTP, mật
// khẩu mới, xác nhận, nút và liên kết quay lại.
export default async function ForgotPasswordLoading() {
  const t = await getTranslations("shop.state")
  return (
    <ShopSkeleton label={t("loading")}>
      <AuthFrameSkeleton fields={4} subtitle />
    </ShopSkeleton>
  )
}
