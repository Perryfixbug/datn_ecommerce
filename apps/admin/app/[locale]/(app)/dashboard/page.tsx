import { getTranslations } from "next-intl/server"

import { DashboardOverview } from "@/components/admin-shell/dashboard-overview"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: "adminShell.dashboard" })
  return { title: t("title") }
}

export default function DashboardPage() {
  return <DashboardOverview />
}
