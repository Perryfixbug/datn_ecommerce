import { getLocale, getTranslations } from "next-intl/server"
import { redirect } from "next/navigation"

import { AuthFrame } from "@/components/account/auth-frame"
import { RegisterForm } from "@/components/account/register-form"
import { sellerAppHref } from "@/lib/seller-link"

type Props = { searchParams: Promise<{ role?: string | string[] }> }

export async function generateMetadata() {
  const t = await getTranslations("account.meta")
  return { title: t("register") }
}

export default async function RegisterPage({ searchParams }: Props) {
  // Đăng ký người bán nằm ở apps/seller; giữ liên kết cũ `?role=seller`.
  if ((await searchParams).role === "seller")
    redirect(sellerAppHref("/register", await getLocale()))
  const t = await getTranslations("account.register")
  return (
    <AuthFrame title={t("title")}>
      <RegisterForm />
    </AuthFrame>
  )
}
