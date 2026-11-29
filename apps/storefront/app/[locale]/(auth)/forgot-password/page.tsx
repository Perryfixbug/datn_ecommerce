import { getLocale, getTranslations } from "next-intl/server"
import { redirect } from "next/navigation"

import { AuthFrame } from "@/components/account/auth-frame"
import { PasswordResetForm } from "@/components/account/password-reset-form"
import { sellerAppHref } from "@/lib/seller-link"

type Props = { searchParams: Promise<{ role?: string | string[] }> }

export async function generateMetadata() {
  const t = await getTranslations("account.meta")
  return { title: t("forgotPassword") }
}

export default async function ForgotPasswordPage({ searchParams }: Props) {
  // Quên mật khẩu người bán nằm ở apps/seller; giữ liên kết cũ `?role=seller`.
  if ((await searchParams).role === "seller")
    redirect(sellerAppHref("/forgot-password", await getLocale()))
  const t = await getTranslations("account")
  return (
    <AuthFrame title={t("forgot.title")} subtitle={t("forgot.subtitle")}>
      <PasswordResetForm
        successHref="/login"
        backHref="/login"
        backLabel={t("common.backToLogin")}
      />
    </AuthFrame>
  )
}
