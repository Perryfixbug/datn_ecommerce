import type { ShopSupportCasesListSupportCasesQueryResult } from "@shared/api-client/shop"

// Khóa dịch cho enum hồ sơ hỗ trợ. Kiểu Record đầy đủ để giá trị mới sau
// codegen báo lỗi typecheck tại đây.

type Summary = ShopSupportCasesListSupportCasesQueryResult["items"][number]

export type CaseKind = Summary["kind"]
export type CaseStatus = Summary["status"]

export const CASE_KINDS: Record<CaseKind, CaseKind> = {
  complaint: "complaint",
  report: "report",
  dispute: "dispute",
}

export const CASE_STATUSES: Record<CaseStatus, CaseStatus> = {
  ChoXuLy: "ChoXuLy",
  DaXuLy: "DaXuLy",
}
