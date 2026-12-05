import { publicShortVideosGetShortVideo } from "@shared/api-client/shop"
import { notFound } from "next/navigation"

import { videoItem } from "@/components/live/feed-helpers"
import { FeedPage } from "@/components/live/feed-page"
import { validId } from "@/components/videos/video-helpers"
import { loadCatalog } from "@/lib/catalog"

export const dynamic = "force-dynamic"

/** C-071: mở feed "Livestream & Video" tại một video ngắn. */
export default async function VideoWatchPage({
  params,
}: {
  params: Promise<{ locale: string; videoId: string }>
}) {
  const { locale, videoId } = await params
  if (!validId(videoId)) notFound()
  const result = await loadCatalog((options) =>
    publicShortVideosGetShortVideo(videoId, options)
  )
  if (result.status === "unavailable") notFound()
  return (
    <FeedPage
      locale={locale}
      start={result.status === "ready" ? videoItem(result.data) : undefined}
    />
  )
}
