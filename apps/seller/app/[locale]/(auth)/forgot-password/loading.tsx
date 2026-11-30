import { getTranslations } from "next-intl/server"

import { AuthFrameSkeleton } from "@/components/seller/seller-skeletons"

/**
 * Khung chờ quên mật khẩu: tiêu đề kèm đoạn hướng dẫn, form 4 trường (email,
 * OTP, mật khẩu mới, nhập lại), nút đặt lại và liên kết về đăng nhập.
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return <AuthFrameSkeleton label={t("loading")} fields={4} subtitle />
}
