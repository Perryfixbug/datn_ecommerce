import { getTranslations } from "next-intl/server"
import type { ReactNode } from "react"

import { Link } from "@/i18n/navigation"

// Trang xác thực kênh người bán: đầu trang thương hiệu tối giản, bố cục ảnh
// ghép + form nằm trong `AuthFrame`.
export default async function AuthLayout({
  children,
}: {
  children: ReactNode
}) {
  const t = await getTranslations("seller.shell")
  return (
    <div className="min-h-svh bg-[#f9f6f2] text-[#252821] scheme-light">
      <header className="flex min-h-20 items-center bg-[#fcf3e8] px-4 md:min-h-28 md:px-24">
        <Link href="/login" className="flex items-baseline gap-2.5">
          <strong className="text-[28px] font-bold">{t("brand")}</strong>
          <span className="text-sm">{t("channel")}</span>
        </Link>
      </header>
      <main>{children}</main>
    </div>
  )
}
