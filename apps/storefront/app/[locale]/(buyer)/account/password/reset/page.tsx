import { getTranslations } from "next-intl/server"

import { AccountPasswordReset } from "@/components/account/account-password-reset"

export async function generateMetadata() {
  const t = await getTranslations("account.meta")
  return { title: t("resetPassword") }
}

export default function Page() {
  return <AccountPasswordReset />
}
