import { getTranslations } from "next-intl/server"

import { ProfileOverview } from "@/components/account/profile-overview"

export async function generateMetadata() {
  const t = await getTranslations("account.meta")
  return { title: t("profile") }
}

export default function Page() {
  return <ProfileOverview />
}
