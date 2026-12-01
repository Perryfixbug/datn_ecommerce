import { getTranslations } from "next-intl/server"

import { AuthFrameSkeleton } from "@/components/seller/seller-skeletons"

/**
 * Khung chờ đăng nhập người bán: ảnh ghép + form 2 trường (email, mật khẩu),
 * liên kết quên mật khẩu, nút đăng nhập và dòng chuyển sang đăng ký.
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return <AuthFrameSkeleton label={t("loading")} fields={2} forgotLink />
}
