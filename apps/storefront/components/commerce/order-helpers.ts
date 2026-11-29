import * as shop from "@shared/api-contract/shop"
import type { z } from "zod"

import type {
  BuyerOrderDetail,
  OrderEvent,
  ReturnFeeBearer,
} from "./commerce-types"

// Helper thuần cho chi tiết đơn, yêu cầu hoàn hàng và gửi hàng trả.

export const MAX_EVIDENCE =
  shop.buyerOrdersRequestBuyerReturnBodyEvidenceUrlsMax
export const RETURN_REASON_MAX = shop.buyerOrdersRequestBuyerReturnBodyReasonMax
export const RETURN_DESCRIPTION_MAX =
  shop.buyerOrdersRequestBuyerReturnBodyDescriptionMax
export const TRACKING_CODE_MAX =
  shop.buyerOrdersMarkBuyerReturnShippedBodyTrackingCodeMax

/** Tách danh sách URL bằng chứng, mỗi dòng một URL, bỏ dòng trống và trùng. */
export function evidenceList(text: string) {
  return [
    ...new Set(
      text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
    ),
  ]
}

export type ReturnFormField =
  | "reason"
  | "description"
  | "evidenceUrls"
  | "returnShippingFeeBearer"

export type ReturnFormResult =
  | { ok: true; data: z.infer<typeof shop.BuyerOrdersRequestBuyerReturnBody> }
  | { ok: false; fields: ReturnFormField[] }

/** Chuyển form hoàn hàng sang body theo schema sinh từ TypeSpec. */
export function returnRequestBody(form: {
  reason: string
  description: string
  evidence: string
  bearer: ReturnFeeBearer | ""
}): ReturnFormResult {
  const parsed = shop.BuyerOrdersRequestBuyerReturnBody.safeParse({
    reason: form.reason.trim(),
    description: form.description.trim(),
    evidenceUrls: evidenceList(form.evidence),
    returnShippingFeeBearer: form.bearer || undefined,
  })
  if (parsed.success) return { ok: true, data: parsed.data }
  const fields = new Set<ReturnFormField>()
  for (const issue of parsed.error.issues) {
    const field = issue.path[0]
    if (
      field === "reason" ||
      field === "description" ||
      field === "evidenceUrls" ||
      field === "returnShippingFeeBearer"
    )
      fields.add(field)
  }
  return { ok: false, fields: [...fields] }
}

export type ShipmentResult =
  | {
      ok: true
      data: z.infer<typeof shop.BuyerOrdersMarkBuyerReturnShippedBody>
    }
  | { ok: false }

/** Mã vận đơn gửi trả là tùy chọn; chuỗi rỗng thì bỏ trường. */
export function returnShipmentBody(trackingCode: string): ShipmentResult {
  const code = trackingCode.trim()
  const parsed = shop.BuyerOrdersMarkBuyerReturnShippedBody.safeParse(
    code ? { trackingCode: code } : {}
  )
  return parsed.success ? { ok: true, data: parsed.data } : { ok: false }
}

/** Dòng thời gian hợp đồng sắp tăng dần; màn hình hiển thị mới nhất trước. */
export function newestFirst<T extends Pick<OrderEvent, "occurredAt">>(
  events: readonly T[]
) {
  return events
    .map((event, index) => ({ event, index }))
    .sort(
      (a, b) =>
        Date.parse(b.event.occurredAt) - Date.parse(a.event.occurredAt) ||
        b.index - a.index
    )
    .map(({ event }) => event)
}

const TIMESTAMP_KEYS = [
  "placedAt",
  "confirmedAt",
  "shippedAt",
  "expectedDeliveryDate",
  "deliveredAt",
  "receivedAt",
  "cancelledAt",
] as const satisfies readonly (keyof BuyerOrderDetail["timestamps"])[]

/** Các mốc thời gian đã có giá trị, theo thứ tự vòng đời đơn. */
export function timestampRows(timestamps: BuyerOrderDetail["timestamps"]) {
  return TIMESTAMP_KEYS.flatMap((key) => {
    const value = timestamps[key]
    return value ? [{ key, value }] : []
  })
}

/** Hạn yêu cầu hoàn còn hiệu lực tại thời điểm `now`. */
export function returnWindowOpen(
  deadline: string | null | undefined,
  now: Date = new Date()
) {
  return Boolean(deadline) && Date.parse(deadline ?? "") > now.getTime()
}
