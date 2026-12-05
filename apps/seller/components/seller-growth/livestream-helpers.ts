import type {
  PublicLivestreamsCreateLivestreamCommentMutationResult,
  SellerLivestreamsCreateMutationBody,
  SellerLivestreamsGetIngestQueryResult,
  SellerLivestreamsGetLivestreamQueryResult,
} from "@shared/api-client/shop"
import * as shop from "@shared/api-contract/shop"

import type { SellerTone } from "../seller/seller-helpers"
import type { FormErrorCode } from "./growth-helpers"

// Logic thuần cho màn livestream của kênh người bán (S-055–S-058). Kiểu lấy từ client
// sinh tự động; ràng buộc đầu vào dùng schema Zod sinh từ TypeSpec.

export type Livestream = SellerLivestreamsGetLivestreamQueryResult
export type LivestreamStatus = Livestream["status"]
export type LivestreamSource = Livestream["source"]
export type LivestreamInput = SellerLivestreamsCreateMutationBody
export type LivestreamIngest = SellerLivestreamsGetIngestQueryResult
/** Bình luận trong luồng SSE của người bán: như của người xem, kèm cờ đã ẩn. */
export type LiveComment =
  PublicLivestreamsCreateLivestreamCommentMutationResult & { hidden?: boolean }

export const MAX_LIVE_PRODUCTS = shop.sellerLivestreamsCreateBodyProductIdsMax
export const LIVE_SOURCES: LivestreamSource[] = ["OBS", "Camera"]
/** Làm mới trạng thái phiên trong phòng điều khiển (ms); bình luận nhận qua SSE. */
export const ROOM_POLL_MS = 4000

/** Luồng SSE bình luận của phiên (qua proxy cùng origin, kèm phiên đăng nhập). */
export function sellerCommentStreamUrl(storeId: string, streamId: string) {
  return `/api/v1/seller/stores/${encodeURIComponent(storeId)}/livestreams/${encodeURIComponent(streamId)}/comments/stream`
}

const statusTones: Record<LivestreamStatus, SellerTone> = {
  ChuanBi: "amber",
  DangPhat: "green",
  DaKetThuc: "neutral",
}

export function liveStatusTone(status: LivestreamStatus) {
  return statusTones[status]
}

export type LiveField = "title" | "coverImageUrl" | "source" | "productIds"

export interface LiveFormState {
  title: string
  coverImageUrl: string
  source: LivestreamSource
  productIds: string[]
}

export function emptyLiveForm(): LiveFormState {
  return { title: "", coverImageUrl: "", source: "Camera", productIds: [] }
}

/** Form tạo phiên → payload; lỗi theo trường dùng mã lỗi form chung. */
export function buildLiveInput(form: LiveFormState): {
  data?: LivestreamInput
  errors: Partial<Record<LiveField, FormErrorCode>>
} {
  const errors: Partial<Record<LiveField, FormErrorCode>> = {}
  const title = form.title.trim()
  const coverImageUrl = form.coverImageUrl.trim()
  const productIds = [...new Set(form.productIds)]
  if (!title) errors.title = "required"
  else if (title.length > shop.sellerLivestreamsCreateBodyTitleOneMax)
    errors.title = "tooLong"
  if (!coverImageUrl) errors.coverImageUrl = "required"
  else if (
    !shop.sellerLivestreamsCreateBodyCoverImageUrlOneRegExp.test(coverImageUrl)
  )
    errors.coverImageUrl = "urlFormat"
  if (productIds.length > MAX_LIVE_PRODUCTS) errors.productIds = "tooMany"
  const payload: LivestreamInput = {
    title,
    coverImageUrl,
    source: form.source,
    productIds,
  }
  const parsed = shop.SellerLivestreamsCreateBody.safeParse(payload)
  if (!parsed.success)
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as LiveField | undefined
      if (field && !errors[field]) errors[field] = "invalid"
    }
  if (Object.keys(errors).length > 0 || !parsed.success) return { errors }
  return { data: payload, errors }
}

/** Thời lượng phiên dạng h:mm:ss hoặc m:ss; null khi chưa bắt đầu. */
export function liveDuration(
  startedAt: string | null,
  endedAt: string | null,
  now: number = Date.now()
) {
  if (!startedAt) return null
  const end = endedAt ? new Date(endedAt).getTime() : now
  const total = Math.max(
    0,
    Math.floor((end - new Date(startedAt).getTime()) / 1000)
  )
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = String(total % 60).padStart(2, "0")
  return hours
    ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`
    : `${minutes}:${seconds}`
}

/** Che stream key khi chưa bấm hiện: giữ 4 ký tự cuối. */
export function maskKey(value: string) {
  return value.length <= 4 ? "••••" : `${"•".repeat(12)}${value.slice(-4)}`
}

/** Danh sách sản phẩm sau khi đổi ghim: ghim lại cùng sản phẩm là bỏ ghim. */
export function nextPinned(current: string | null, productId: string) {
  return current === productId ? null : productId
}
