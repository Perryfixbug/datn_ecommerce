import { FeedPage } from "@/components/live/feed-page"
import { validId } from "@/components/videos/video-helpers"

// Phiên đang phát thay đổi liên tục: luôn render theo request.
export const dynamic = "force-dynamic"

/** Feed "Livestream & Video": phiên đang phát rồi tới video ngắn; `?storeId=` lọc gian hàng. */
export default async function LivePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams])
  return (
    <FeedPage
      locale={locale}
      storeId={validId(query.storeId) ? query.storeId : undefined}
    />
  )
}
