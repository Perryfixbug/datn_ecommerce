import { getTranslations } from "next-intl/server"

import { NotificationsCenter } from "@/components/admin-shell/notifications-center"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  const t = await getTranslations({
    locale,
    namespace: "adminShell.notifications",
  })
  return { title: t("title") }
}

export default function NotificationsPage() {
  return <NotificationsCenter />
}
