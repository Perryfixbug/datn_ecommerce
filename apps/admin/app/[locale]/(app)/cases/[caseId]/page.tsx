import { CaseDetailScreen } from "@/components/admin-monitor/case-detail-screen"
import { safeDecode } from "@/components/admin-monitor/monitor-utils"

export default async function Page({
  params,
}: {
  params: Promise<{ caseId: string }>
}) {
  const { caseId } = await params
  // Mã hồ sơ chứa dấu `:` nên có thể đến dưới dạng đã mã hóa phần trăm.
  return <CaseDetailScreen caseId={safeDecode(caseId)} />
}
