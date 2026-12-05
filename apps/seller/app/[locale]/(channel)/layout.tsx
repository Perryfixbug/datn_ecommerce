import { getLocale, getTranslations } from "next-intl/server"
import { Suspense, type ReactNode } from "react"

import { SellerNavigation } from "@/components/anha-seller-navigation"
import { SelectedStoreProvider } from "@/components/seller/selected-store"
import { SellerHeader } from "@/components/seller/seller-header"
import { Link, redirect } from "@/i18n/navigation"
import { getServerSession } from "@/lib/auth-server"
import { withSessionRefresh } from "@/lib/refresh-navigation"
import { getSelectedStoreId } from "@/lib/selected-store-server"

export default async function SellerLayout({
  children,
}: {
  children: ReactNode
}) {
  const [session, locale, t, selectedStoreId] = await Promise.all([
    withSessionRefresh(getServerSession),
    getLocale(),
    getTranslations("seller.shell"),
    getSelectedStoreId(),
  ])
  if (!session)
    return redirect({
      href: { pathname: "/login", query: { next: "/" } },
      locale,
    })
  const isSeller = session.user.role === "NguoiBan"
  const userName = session.user.name ?? session.user.email

  const shell = (
    <div className="min-h-svh bg-[#f9f6f2] text-[#252821] scheme-light">
      {isSeller ? (
        // Header đọc cửa hàng đang chọn (provider dùng useSearchParams) nên cần
        // Suspense khi trang được prerender.
        <Suspense
          fallback={<div className="min-h-20 bg-[#fcf3e8] md:min-h-28" />}
        >
          <SellerHeader userName={userName} />
        </Suspense>
      ) : (
        <header className="flex min-h-20 items-center justify-between gap-3 bg-[#fcf3e8] px-4 md:min-h-28 md:px-24">
          <Link href="/" className="flex items-baseline gap-2.5">
            <strong className="text-[28px] font-bold">{t("brand")}</strong>
            <span className="text-sm">{t("channel")}</span>
          </Link>
          <span className="text-sm">{userName}</span>
        </header>
      )}
      <div className="md:grid md:min-h-[calc(100svh-112px)] md:grid-cols-[240px_minmax(0,1fr)]">
        <Suspense>
          <SellerNavigation />
        </Suspense>
        <main className="min-w-0 space-y-6 px-4 py-8 md:px-14 lg:px-24">
          {isSeller ? (
            children
          ) : (
            <p
              role="alert"
              className="rounded-lg bg-[#fde8e6] p-5 text-sm text-[#b42318]"
            >
              {t("noPermission")}
            </p>
          )}
        </main>
      </div>
    </div>
  )
  // Cửa hàng đang chọn lưu trong cookie phiên; chỉ người bán mới có cửa hàng.
  if (!isSeller) return shell
  return (
    <Suspense fallback={shell}>
      <SelectedStoreProvider initialStoreId={selectedStoreId}>
        {shell}
      </SelectedStoreProvider>
    </Suspense>
  )
}
