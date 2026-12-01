import { getTranslations } from "next-intl/server"
import { Suspense } from "react"

import { CaseHistoryScreen } from "@/components/admin-monitor/case-history-screen"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: "adminMonitor.history" })
  return { title: t("title") }
}

// Màn đọc mã hồ sơ từ URL nên cần ranh giới Suspense.
export default function CaseHistoryPage() {
  return (
    <Suspense fallback={null}>
      <CaseHistoryScreen />
    </Suspense>
  )
}
