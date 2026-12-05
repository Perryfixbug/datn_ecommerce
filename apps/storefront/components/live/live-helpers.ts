import type {
  PublicLivestreamsCreateLivestreamCommentMutationResult,
  PublicLivestreamsGetLivestreamQueryResult,
  PublicLivestreamsListLivestreamsQueryResult,
} from "@shared/api-client/shop"
import { productPath, storePath } from "@shared/ui/lib/public-refs"

// Logic thuần cho màn xem livestream (C-067–C-069).

export type PublicLivestream = PublicLivestreamsGetLivestreamQueryResult
export type LivestreamSummary =
  PublicLivestreamsListLivestreamsQueryResult["items"][number]
export type LiveProduct = PublicLivestream["products"][number]
export type LiveComment = PublicLivestreamsCreateLivestreamCommentMutationResult

export const DETAIL_POLL_MS = 4000
export const COMMENT_MAX = 200

export type LivePlayback = NonNullable<PublicLivestream["playback"]>
export type LiveQuality = "hd" | "sd"

/** Hai mức người xem chọn: 720p (video gốc) và 480p (máy chủ chuyển mã). */
export const LIVE_QUALITIES: { value: LiveQuality; label: string }[] = [
  { value: "hd", label: "720p" },
  { value: "sd", label: "480p" },
]

/** Trang sản phẩm theo mã công khai; dữ liệu cũ chưa có mã thì dùng id. */
export function liveProductHref(product: LiveProduct) {
  return product.productCode
    ? productPath({ name: product.name, code: product.productCode })
    : `/products/${encodeURIComponent(product.productId)}`
}

export function liveStoreHref(store: LivestreamSummary["store"]) {
  return store.code
    ? storePath({ name: store.name, code: store.code })
    : `/stores/${encodeURIComponent(store.storeId)}`
}

/** Nội dung bình luận hợp lệ: 1–200 ký tự sau khi bỏ khoảng trắng hai đầu. */
/** Luồng SSE bình luận của phiên (qua proxy cùng origin). */
export function liveCommentStreamUrl(streamId: string) {
  return `/api/v1/livestreams/${encodeURIComponent(streamId)}/comments/stream`
}

export function commentText(value: string) {
  const text = value.trim()
  return text.length > 0 && text.length <= COMMENT_MAX ? text : null
}
