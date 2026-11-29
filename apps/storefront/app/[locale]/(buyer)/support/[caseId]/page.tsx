import { decodeRouteParam } from "@/components/engage/engage-helpers"
import { SupportCaseDetail } from "@/components/engage/support-detail"

export default async function SupportCasePage({
  params,
}: {
  params: Promise<{ caseId: string }>
}) {
  const { caseId } = await params
  return <SupportCaseDetail caseId={decodeRouteParam(caseId)} />
}
