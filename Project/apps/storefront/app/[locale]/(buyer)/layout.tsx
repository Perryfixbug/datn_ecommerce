import { getLocale } from "next-intl/server"
import type { ReactNode } from "react"
import { AnhaStorefront } from "@/components/anha-storefront"

export default async function BuyerLayout({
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
      {children}
    </AnhaStorefront>
  )
}
