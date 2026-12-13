import { getTranslations } from "next-intl/server"
import * as admin from "@shared/api-contract/admin"

import { DeliverySimulation } from "@/components/admin-ops/delivery-simulation"
import { normalizeSearch } from "@/components/admin-ops/ops-helpers"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  const t = await getTranslations({
    locale,
    namespace: "adminOps.deliverySimulation",
  })
  return { title: t("title") }
}

export default async function DeliverySimulationPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>
}) {
  const { q } = await searchParams
  const search = normalizeSearch(
    q,
    admin.deliverySimulationListShippingOrdersQueryQMax
  )
  // key đổi theo từ khóa để danh sách quay về trang đầu (bỏ cursor cũ).
  return <DeliverySimulation key={search ?? ""} search={search} />
}
