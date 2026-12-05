import { publicLivestreamsGetLivestream } from "@shared/api-client/shop"
import { notFound } from "next/navigation"
import { getTranslations } from "next-intl/server"

import { AnhaStorefront } from "@/components/anha-storefront"
import { LiveWatch } from "@/components/live/live-watch"
import { searchActionFor } from "@/components/shop/shop-helpers"
import { ShopState } from "@/components/shop/shop-state"
import { Link } from "@/i18n/navigation"
import { getServerSession } from "@/lib/auth-server"
import { loadCatalog } from "@/lib/catalog"
import { withSessionRefresh } from "@/lib/refresh-navigation"

export const dynamic = "force-dynamic"

/** C-068/C-069: xem livestream, sản phẩm ghim và bình luận. */
export default async function LiveWatchPage({
  params,
}: {
  params: Promise<{ locale: string; streamId: string }>
}) {
  const { locale, streamId } = await params
  if (!/^[1-9][0-9]{0,18}$/.test(streamId)) notFound()
  const [t, result, session] = await Promise.all([
    getTranslations("live.watch"),
    loadCatalog((options) => publicLivestreamsGetLivestream(streamId, options)),
    withSessionRefresh(getServerSession),
  ])
  if (result.status === "unavailable") notFound()

  return (
    <AnhaStorefront search="" searchAction={searchActionFor(locale)}>
      <section className="anha-shop-width py-8">
        <Link
          href="/live"
          className="text-sm font-semibold text-[#247456] hover:underline"
        >
          {t("back")}
        </Link>
        <div className="mt-4">
          {result.status === "ready" ? (
            <LiveWatch
              initial={result.data}
              signedIn={session?.user.role === "NguoiMua"}
            />
          ) : (
            <ShopState kind="error" />
          )}
        </div>
      </section>
    </AnhaStorefront>
  )
}
