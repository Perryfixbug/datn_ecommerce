import { getLocale } from "next-intl/server"
import type { ReactNode } from "react"
import { AnhaStorefront } from "@/components/anha-storefront"
import { searchActionFor } from "@/components/shop/shop-helpers"

/** Các trang người mua dùng cùng vỏ đầu trang/chân trang với trang chủ. */
export default async function BuyerLayout({
  children,
}: {
  children: ReactNode
}) {
  const locale = await getLocale()
  return (
    <AnhaStorefront search="" searchAction={searchActionFor(locale)}>
      {children}
    </AnhaStorefront>
  )
}
