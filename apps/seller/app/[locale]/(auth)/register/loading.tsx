import { getTranslations } from "next-intl/server"

import { AuthFrameSkeleton } from "@/components/seller/seller-skeletons"

/**
 * Khung chờ đăng ký người bán: ảnh ghép + form 4 trường (email, điện thoại, mật
 * khẩu, nhập lại), nút đăng ký và dòng chuyển sang đăng nhập.
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return <AuthFrameSkeleton label={t("loading")} fields={4} />
}
