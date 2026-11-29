import { getTranslations } from "next-intl/server"

import { ChangePasswordForm } from "@/components/account/change-password-form"

export async function generateMetadata() {
  const t = await getTranslations("account.meta")
  return { title: t("password") }
}

export default function Page() {
  return <ChangePasswordForm />
}
