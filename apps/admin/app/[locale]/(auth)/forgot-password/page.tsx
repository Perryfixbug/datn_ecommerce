import { getTranslations } from "next-intl/server"

import { ForgotPasswordForm } from "@/components/admin-shell/forgot-password-form"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: "adminShell.forgot" })
  return { title: t("title") }
}

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm />
}
