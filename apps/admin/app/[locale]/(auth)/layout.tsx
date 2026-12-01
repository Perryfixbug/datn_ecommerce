import { getTranslations } from "next-intl/server"
import type { ReactNode } from "react"

import { Link } from "@/i18n/navigation"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: "meta" })
  return { title: t("login") }
}

export default async function AuthLayout({
  children,
}: {
  children: ReactNode
}) {
  const t = await getTranslations("adminShell.brand")
  return (
    <div className="min-h-svh bg-[#f9f6f2] text-[#252821] scheme-light">
      <header className="flex min-h-20 items-center bg-[#efe4d6] px-[6.7vw] md:min-h-28">
        <Link href="/login" className="flex items-baseline gap-3">
          <strong className="text-[28px] font-bold tracking-tight">
            {t("name")}
          </strong>
          <span className="text-sm">{t("internal")}</span>
        </Link>
      </header>
      <main className="flex justify-center px-4 py-10 md:py-16">
        {children}
      </main>
    </div>
  )
}
