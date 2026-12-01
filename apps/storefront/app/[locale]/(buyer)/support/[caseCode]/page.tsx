import * as shop from "@shared/api-contract/shop"
import { notFound } from "next/navigation"

import { decodeRouteParam } from "@/components/engage/engage-helpers"
import { SupportCaseDetail } from "@/components/engage/support-detail"

/** Chi tiết hồ sơ hỗ trợ theo mã hồ sơ (BC…, TC…, `<mã đơn>-<n>`). */
export default async function SupportCasePage({
  params,
}: {
  params: Promise<{ caseCode: string }>
}) {
  const code = decodeRouteParam((await params).caseCode)
  if (!shop.shopSupportCasesGetSupportCaseByCodePathCaseCodeRegExp.test(code))
    notFound()
  return <SupportCaseDetail caseCode={code.toUpperCase()} />
}
