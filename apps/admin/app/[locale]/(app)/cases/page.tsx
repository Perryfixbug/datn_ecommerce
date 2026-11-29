import { getTranslations } from "next-intl/server"
import { Suspense } from "react"

import { CasesScreen } from "@/components/admin-monitor/cases-screen"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: "adminMonitor.cases" })
  return { title: t("title") }
}

// Màn đọc tab và hồ sơ đang chọn từ URL nên cần ranh giới Suspense.
export default function CasesPage() {
  return (
    <Suspense fallback={null}>
      <CasesScreen />
    </Suspense>
  )
}
