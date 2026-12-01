import { getLocale } from "next-intl/server"
import type { ReactNode } from "react"
import { AnhaStorefront } from "@/components/anha-storefront"

// Trang xác thực dùng chung khung đầu/cuối trang người mua; bố cục cột giữa
// của từng trang nằm trong `AuthFrame`.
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
      {children}
    </AnhaStorefront>
  )
}
