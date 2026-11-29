import { getTranslations } from "next-intl/server"

import { StoreList } from "@/components/admin-ops/store-list"
import { parseStoreTab } from "@/components/admin-ops/ops-helpers"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: "adminOps.stores" })
  return { title: t("title") }
}

export default async function StoresPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>
}) {
  const { status, q } = await searchParams
  const tab = parseStoreTab(status)
  // key đổi theo bộ lọc để danh sách quay về trang đầu (bỏ cursor cũ).
  return <StoreList key={`${tab}|${q ?? ""}`} tab={tab} search={q} />
}
