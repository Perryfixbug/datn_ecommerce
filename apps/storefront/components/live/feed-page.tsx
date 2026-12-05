import {
  publicLivestreamsListLivestreams,
  publicShortVideosListShortVideos,
} from "@shared/api-client/shop"

import { AnhaStorefront } from "@/components/anha-storefront"
import { searchActionFor } from "@/components/shop/shop-helpers"
import { ShopState } from "@/components/shop/shop-state"
import { VIDEO_PAGE_SIZE } from "@/components/videos/video-helpers"
import { getServerSession } from "@/lib/auth-server"
import { loadCatalog } from "@/lib/catalog"
import { withSessionRefresh } from "@/lib/refresh-navigation"

import { buildFeed, type FeedItem } from "./feed-helpers"
import { FeedEmpty, MediaFeed } from "./media-feed"

/** Số phiên đang phát tối đa đưa vào feed (C-067 cho tối đa 50 mỗi trang). */
const FEED_LIVES = 50

/**
 * Trang "Livestream & Video" (C-067, C-070): phiên đang phát và video ngắn trộn ngẫu nhiên. `start`
 * là mục mở từ URL (`/live/[id]`, `/videos/[id]`); `storeId` giới hạn feed trong một
 * gian hàng.
 */
export async function FeedPage({
  locale,
  start,
  storeId,
}: {
  locale: string
  start?: FeedItem
  storeId?: string
}) {
  const [lives, videos, session] = await Promise.all([
    loadCatalog((options) =>
      publicLivestreamsListLivestreams({ limit: FEED_LIVES, storeId }, options)
    ),
    loadCatalog((options) =>
      publicShortVideosListShortVideos(
        { limit: VIDEO_PAGE_SIZE, storeId },
        options
      )
    ),
    withSessionRefresh(getServerSession),
  ])
  const failed = lives.status !== "ready" && videos.status !== "ready"
  const pool = buildFeed(
    lives.status === "ready" ? lives.data.items : [],
    videos.status === "ready" ? videos.data.items : [],
    start
  )

  return (
    <AnhaStorefront search="" searchAction={searchActionFor(locale)}>
      {failed && !start ? (
        <div className="anha-shop-width py-10">
          <ShopState kind="error" />
        </div>
      ) : pool.length === 0 ? (
        <FeedEmpty />
      ) : (
        <MediaFeed
          pool={pool}
          start={start}
          nextCursor={videos.status === "ready" ? videos.data.nextCursor : null}
          storeId={storeId}
          signedIn={session?.user.role === "NguoiMua"}
        />
      )}
    </AnhaStorefront>
  )
}
