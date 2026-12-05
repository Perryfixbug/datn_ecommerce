import type { PublicShortVideo } from "@/components/videos/video-helpers"

import type { LivestreamSummary, PublicLivestream } from "./live-helpers"

// Logic thuần cho feed "Livestream & Video": phiên đang phát và video ngắn trộn ngẫu
// nhiên, livestream được ưu tiên gấp LIVE_WEIGHT lần. Mục đã xem (lưu localStorage)
// không hiện lại cho tới khi xem hết một lượt.

export type FeedItem =
  | { kind: "live"; id: string; live: LivestreamSummary | PublicLivestream }
  | { kind: "video"; id: string; video: PublicShortVideo }

/** Số video gợi ý trong mục "Mẹo hay" dưới trình phát. */
const SUGGESTED_VIDEOS = 3
/** Tải thêm video khi còn ít hơn số mục này phía sau mục đang xem. */
export const PREFETCH_AHEAD = 3
/** Một lần cuộn chuột trên trình phát phải đủ lớn mới chuyển nội dung. */
const WHEEL_THRESHOLD = 30
/** Livestream có khả năng xuất hiện sớm gấp 5 lần một video khi trộn. */
const LIVE_WEIGHT = 5
/** Giới hạn số mục đã xem lưu trong localStorage. */
const SEEN_LIMIT = 1000

export function liveItem(live: LivestreamSummary | PublicLivestream): FeedItem {
  return { kind: "live", id: live.streamId, live }
}

export function videoItem(video: PublicShortVideo): FeedItem {
  return { kind: "video", id: video.videoId, video }
}

export function feedKey(item: FeedItem) {
  return `${item.kind}-${item.id}`
}

export function feedHref(item: FeedItem) {
  return item.kind === "live" ? `/live/${item.id}` : `/videos/${item.id}`
}

/** Dữ liệu chi tiết (có `playback`) thì không cần tải lại khi mở phiên. */
export function isLiveDetail(
  live: LivestreamSummary | PublicLivestream
): live is PublicLivestream {
  return "playback" in live
}

/**
 * Tập mục của feed (không trùng). Mục mở từ URL thay bản tóm tắt cùng mã vì có sẵn
 * chi tiết, hoặc được thêm vào khi không có trong trang đầu (phiên đã kết thúc, video cũ).
 */
export function buildFeed(
  lives: (LivestreamSummary | PublicLivestream)[],
  videos: PublicShortVideo[],
  start?: FeedItem
) {
  const pool = [...lives.map(liveItem), ...videos.map(videoItem)]
  if (!start) return pool
  const rest = pool.filter((item) => feedKey(item) !== feedKey(start))
  return [start, ...rest]
}

/** Thêm video của trang tiếp theo vào tập mục, bỏ video đã có. */
export function mergeVideos(pool: FeedItem[], videos: PublicShortVideo[]) {
  const known = new Set(pool.map(feedKey))
  return [
    ...pool,
    ...videos.map(videoItem).filter((item) => !known.has(feedKey(item))),
  ]
}

/**
 * Trộn ngẫu nhiên có trọng số (Efraimidis–Spirakis): mỗi mục nhận khóa -ln(u)/w rồi
 * xếp tăng dần, nên livestream (w = 5) thường đứng trước video (w = 1).
 */
export function weightedShuffle(items: FeedItem[], random = Math.random) {
  return items
    .map((item) => ({
      item,
      key: -Math.log(1 - random()) / (item.kind === "live" ? LIVE_WEIGHT : 1),
    }))
    .sort((a, b) => a.key - b.key)
    .map(({ item }) => item)
}

/** Mục chưa xem và chưa nằm trong phần feed phía trước người xem. */
export function unseenItems(
  pool: FeedItem[],
  ahead: ReadonlySet<string>,
  seen: ReadonlySet<string>
) {
  return pool.filter((item) => {
    const key = feedKey(item)
    return !seen.has(key) && !ahead.has(key)
  })
}

/** Khóa localStorage theo phạm vi feed: toàn sàn hoặc một gian hàng. */
export function seenStorageKey(storeId?: string) {
  return storeId ? `anha-feed-seen:${storeId}` : "anha-feed-seen"
}

export function readSeen(key: string): Set<string> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "[]")
    return new Set(
      Array.isArray(value)
        ? value.filter((item): item is string => typeof item === "string")
        : []
    )
  } catch {
    return new Set()
  }
}

/** Ghi các mục đã xem; chỉ giữ SEEN_LIMIT mục gần nhất. Lỗi bộ nhớ thì bỏ qua. */
export function writeSeen(key: string, seen: ReadonlySet<string>) {
  try {
    localStorage.setItem(key, JSON.stringify([...seen].slice(-SEEN_LIMIT)))
  } catch {
    // Trình duyệt chặn hoặc hết dung lượng: feed vẫn chạy, chỉ không nhớ mục đã xem.
  }
}

/** Video sắp tới sau mục đang xem (không trùng); hết danh sách thì quay lại từ đầu. */
export function suggestedVideos(
  items: FeedItem[],
  index: number,
  max = SUGGESTED_VIDEOS
) {
  // Một mục có thể xuất hiện ở nhiều lượt nên giữ vị trí theo chỉ số, bỏ trùng mã.
  const order = [
    ...items.map((item, at) => ({ item, index: at })).slice(index + 1),
    ...items.map((item, at) => ({ item, index: at })).slice(0, index),
  ]
  const current = items[index] ? feedKey(items[index]) : null
  const picked = new Set<string>()
  return order
    .filter(({ item }) => {
      const key = feedKey(item)
      if (item.kind !== "video" || key === current || picked.has(key))
        return false
      picked.add(key)
      return true
    })
    .slice(0, max)
}

/** Hướng chuyển theo cuộn chuột: 1 là xuống (mục sau), -1 là lên, 0 là bỏ qua. */
export function wheelStep(deltaY: number, threshold = WHEEL_THRESHOLD) {
  if (deltaY >= threshold) return 1
  if (deltaY <= -threshold) return -1
  return 0
}
