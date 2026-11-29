import { getTranslations } from "next-intl/server"

import { HomepageScreen } from "@/components/admin-content/homepage-screen"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  const t = await getTranslations({
    locale,
    namespace: "adminContent.homepage",
  })
  return { title: t("title") }
}

export default function HomepagePage() {
  return <HomepageScreen />
}
