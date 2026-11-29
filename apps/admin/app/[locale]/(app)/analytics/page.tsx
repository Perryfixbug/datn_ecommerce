import { getTranslations } from "next-intl/server"

import { AnalyticsScreen } from "@/components/admin-monitor/analytics-screen"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  const t = await getTranslations({
    locale,
    namespace: "adminMonitor.analytics",
  })
  return { title: t("title") }
}

export default function AnalyticsPage() {
  return <AnalyticsScreen />
}
