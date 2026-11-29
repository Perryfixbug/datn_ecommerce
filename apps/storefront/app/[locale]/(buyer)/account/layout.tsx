import { getTranslations } from "next-intl/server"
import type { ReactNode } from "react"

import { AccountCover } from "@/components/account/account-cover"
import { Link } from "@/i18n/navigation"

// Khu vực tài khoản người mua (proxy.ts yêu cầu cookie phiên). Ảnh bìa và tab
// dùng chung cho hồ sơ, chỉnh sửa hồ sơ, mật khẩu và sổ địa chỉ.
export default async function AccountLayout({
  children,
}: {
  children: ReactNode
}) {
  const t = await getTranslations("account.common")
  return (
    <div className="anha-shop-width pt-8 pb-16">
      <Link href="/" className="text-sm font-semibold text-[#247456]">
        ‹ {t("backHome")}
      </Link>
      <div className="mt-4">
        <AccountCover />
      </div>
      {children}
    </div>
  )
}
