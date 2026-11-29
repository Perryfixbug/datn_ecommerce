import { getTranslations } from "next-intl/server"

import { AuthFrame } from "@/components/auth/auth-frame"
import { PasswordResetForm } from "@/components/auth/password-reset-form"

export async function generateMetadata() {
  const t = await getTranslations("account.meta")
  return { title: t("forgotPassword") }
}

export default async function ForgotPasswordPage() {
  const t = await getTranslations("account.forgot")
  return (
    <AuthFrame title={t("title")} subtitle={t("subtitle")}>
      <PasswordResetForm />
    </AuthFrame>
  )
}
