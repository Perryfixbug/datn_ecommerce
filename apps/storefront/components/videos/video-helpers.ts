import type { PublicShortVideosGetShortVideoQueryResult } from "@shared/api-client/shop"

// Logic thuần cho video ngắn (C-070, C-071).

export type PublicShortVideo = PublicShortVideosGetShortVideoQueryResult

/** Số video mỗi lần tải trong feed "Livestream & Video". */
export const VIDEO_PAGE_SIZE = 24

const ID = /^[1-9][0-9]{0,18}$/

/** ID video/gian hàng hợp lệ trên URL; sai định dạng thì coi như không có. */
export function validId(value: unknown): value is string {
  return typeof value === "string" && ID.test(value)
}
