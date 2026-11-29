import { getLocale, getTranslations } from "next-intl/server"
import type { ReactNode } from "react"
import { AnhaStorefront } from "@/components/anha-storefront"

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
  const locale = await getLocale()
  return (
    <AnhaStorefront
      search=""
      searchAction={locale === "vi" ? "/" : `/${locale}`}
    >
      <div className="mx-auto w-full max-w-[448px] px-4 py-[clamp(3rem,8vw,8rem)]">
        {children}
      </div>
    </AnhaStorefront>
  )
}
