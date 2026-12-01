import { getTranslations } from "next-intl/server"

import { AuthFrame } from "@/components/auth/auth-frame"
import { RegisterForm } from "@/components/auth/register-form"

export async function generateMetadata() {
  const t = await getTranslations("account.meta")
  return { title: t("sellerRegister") }
}

export default async function RegisterPage() {
  const t = await getTranslations("account.register")
  return (
    <AuthFrame title={t("title")}>
      <RegisterForm />
    </AuthFrame>
  )
}
