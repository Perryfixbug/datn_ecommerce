import { getTranslations } from "next-intl/server"

import { AccountManagement } from "@/components/admin-ops/account-management"
import {
  parseAccountRole,
  parseAccountStatus,
} from "@/components/admin-ops/ops-helpers"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: "adminOps.accounts" })
  return { title: t("title") }
}

export default async function AccountsPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string; status?: string; q?: string }>
}) {
  const { role, status, q } = await searchParams
  const accountRole = parseAccountRole(role)
  const accountStatus = parseAccountStatus(status)
  return (
    <AccountManagement
      key={`${accountRole}|${accountStatus ?? ""}|${q ?? ""}`}
      role={accountRole}
      status={accountStatus}
      search={q}
    />
  )
}
