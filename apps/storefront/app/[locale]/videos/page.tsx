import { validId } from "@/components/videos/video-helpers"
import { redirect } from "@/i18n/navigation"

/** Video ngắn nằm chung feed với livestream: chuyển về `/live`, giữ bộ lọc gian hàng. */
export default async function VideosPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams])
  const storeId = validId(query.storeId) ? query.storeId : undefined
  redirect({
    href: { pathname: "/live", query: storeId ? { storeId } : {} },
    locale,
  })
}
