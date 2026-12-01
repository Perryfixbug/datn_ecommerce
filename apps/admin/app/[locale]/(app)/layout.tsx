import { getLocale, getTranslations } from "next-intl/server"
import type { ReactNode } from "react"

import { AdminAccountMenu } from "@/components/admin-shell/admin-account-menu"
import { AdminShellNav } from "@/components/admin-shell/admin-shell-nav"
import { Link, redirect } from "@/i18n/navigation"
import { getServerSession } from "@/lib/auth-server"
import { withSessionRefresh } from "@/lib/refresh-navigation"
import "./anha-admin.css"

export default async function AdminLayout({
  children,
}: {
  children: ReactNode
}) {
  const session = await withSessionRefresh(getServerSession)
  // Locale-aware redirect: `next/navigation`'s would drop the `/en` prefix and
  // bounce an English visitor onto the default-locale sign-in page. Returned so
  // TypeScript narrows `session` — the destructured `redirect` returns `never`
  // but is not a declaration, so it does not drive control-flow analysis.
  if (!session) return redirect({ href: "/login", locale: await getLocale() })

  const t = await getTranslations("adminShell.brand")
  // Không có tên thì hiện email để nhân viên vẫn nhận ra tài khoản đang dùng.
  const name = session.user.name || session.user.email || ""

  return (
    <div className="anha-admin">
      <header className="anha-admin-header">
        <Link
          href="/dashboard"
          className="flex flex-wrap items-baseline gap-x-3"
        >
          <strong className="text-[28px]">{t("name")}</strong>
          <span className="text-sm">{t("internal")}</span>
        </Link>
        <AdminAccountMenu name={name} />
      </header>
      <div className="anha-admin-grid">
        <AdminShellNav />
        <main className="anha-admin-main">{children}</main>
      </div>
    </div>
  )
}
