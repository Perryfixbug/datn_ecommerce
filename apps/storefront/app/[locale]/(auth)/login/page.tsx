import { getLocale, getTranslations } from "next-intl/server"
import { redirect } from "next/navigation"
import { Suspense } from "react"

import { AuthFrame } from "@/components/account/auth-frame"
import { LoginForm } from "@/components/account/login-form"
import { sellerAppHref } from "@/lib/seller-link"

type Props = {
  searchParams: Promise<{ next?: string | string[]; role?: string | string[] }>
}

export async function generateMetadata() {
  const t = await getTranslations("account.meta")
  return { title: t("login") }
}

/** Lối vào cũ của kênh người bán: `?role=seller` hoặc `?next=/seller...`. */
function isSellerEntry({ next, role }: Awaited<Props["searchParams"]>) {
  if (role === "seller") return true
  return typeof next === "string" && /^\/seller(\/|\?|$)/.test(next)
}

export default async function LoginPage({ searchParams }: Props) {
  // Kênh người bán đã tách sang apps/seller: chuyển hướng liên kết cũ sang đó.
  if (isSellerEntry(await searchParams))
    redirect(sellerAppHref("/login", await getLocale()))
  const t = await getTranslations("account.login")
  return (
    <AuthFrame title={t("title")}>
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </AuthFrame>
  )
}
