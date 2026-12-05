import { publicLivestreamsGetLivestream } from "@shared/api-client/shop"
import { notFound } from "next/navigation"

import { liveItem } from "@/components/live/feed-helpers"
import { FeedPage } from "@/components/live/feed-page"
import { validId } from "@/components/videos/video-helpers"
import { loadCatalog } from "@/lib/catalog"

export const dynamic = "force-dynamic"

/** C-068/C-069: mở feed tại một phiên livestream (kể cả phiên đã kết thúc). */
export default async function LiveWatchPage({
  params,
}: {
  params: Promise<{ locale: string; streamId: string }>
}) {
  const { locale, streamId } = await params
  if (!validId(streamId)) notFound()
  const result = await loadCatalog((options) =>
    publicLivestreamsGetLivestream(streamId, options)
  )
  if (result.status === "unavailable") notFound()
  return (
    <FeedPage
      locale={locale}
      start={result.status === "ready" ? liveItem(result.data) : undefined}
    />
  )
}
