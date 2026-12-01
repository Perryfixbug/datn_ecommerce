import { getTranslations } from "next-intl/server"

import { ProfileEditSection } from "@/components/account/profile-edit-form"

export async function generateMetadata() {
  const t = await getTranslations("account.meta")
  return { title: t("editProfile") }
}

export default function Page() {
  return <ProfileEditSection />
}
