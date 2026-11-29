import { getLocale } from "next-intl/server"
import { Suspense, type ReactNode } from "react"

import { SellerNavigation } from "@/components/anha-seller-navigation"
import { Link, redirect } from "@/i18n/navigation"
import { getServerSession } from "@/lib/auth-server"
import { withSessionRefresh } from "@/lib/refresh-navigation"

export default async function SellerLayout({
  children,
}: {
  children: ReactNode
}) {
  const [session, locale] = await Promise.all([
    withSessionRefresh(getServerSession),
    getLocale(),
  ])
  if (!session)
    return redirect({
      href: { pathname: "/login", query: { next: "/seller" } },
      locale,
    })
  return (
    <div className="min-h-svh bg-[#f9f6f2] text-[#252922] scheme-light">
      <header className="flex min-h-20 flex-wrap items-center justify-between gap-3 bg-[#fcf3e8] px-[6.7vw] md:min-h-28">
        <Link href="/" className="flex items-baseline gap-3">
          <strong className="text-[28px]">Anhà</strong>
          <span className="text-sm">Kênh người bán</span>
        </Link>
        <span className="text-sm">
          {session.user.name ?? session.user.email}
        </span>
      </header>
      <div className="md:grid md:min-h-[calc(100svh-112px)] md:grid-cols-[230px_minmax(0,1fr)]">
        <Suspense>
          <SellerNavigation />
        </Suspense>
        <main className="min-w-0 space-y-6 px-[clamp(1rem,7vw,7rem)] py-8">
          {session.user.role === "NguoiBan" ? (
            children
          ) : (
            <p role="alert">Tài khoản hiện tại chưa có quyền người bán.</p>
          )}
        </main>
      </div>
    </div>
  )
}
