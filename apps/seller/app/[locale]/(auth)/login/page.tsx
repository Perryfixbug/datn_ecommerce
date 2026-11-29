import { getTranslations } from "next-intl/server"
import { Suspense } from "react"

import { AuthFrame } from "@/components/auth/auth-frame"
import { LoginForm } from "@/components/auth/login-form"

export async function generateMetadata() {
  const t = await getTranslations("account.meta")
  return { title: t("login") }
}

export default async function LoginPage() {
  const t = await getTranslations("account.login")
  return (
    <AuthFrame title={t("sellerTitle")}>
      {/* Form đọc `?next=` nên cần Suspense khi trang được prerender. */}
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </AuthFrame>
  )
}
