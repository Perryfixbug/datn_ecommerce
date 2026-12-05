import { publicLivestreamsListLivestreams } from "@shared/api-client/shop"
import { Radio, Users } from "lucide-react"
import { getTranslations } from "next-intl/server"

import { AnhaStorefront } from "@/components/anha-storefront"
import { liveStoreHref } from "@/components/live/live-helpers"
import { searchActionFor } from "@/components/shop/shop-helpers"
import { ShopState } from "@/components/shop/shop-state"
import { Link } from "@/i18n/navigation"
import { loadCatalog } from "@/lib/catalog"

// Danh sách phiên đang phát thay đổi liên tục: luôn render theo request.
export const dynamic = "force-dynamic"

/** C-067: các phiên livestream đang phát của gian hàng công khai. */
export default async function LivePage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  const [t, result] = await Promise.all([
    getTranslations("live.list"),
    loadCatalog((options) =>
      publicLivestreamsListLivestreams({ limit: 50 }, options)
    ),
  ])

  return (
    <AnhaStorefront search="" searchAction={searchActionFor(locale)}>
      <section className="anha-shop-width py-10">
        <h1 className="text-[32px] font-semibold text-[#252821]">
          {t("title")}
        </h1>
        <p className="mt-1 text-sm text-[#6b6863]">{t("description")}</p>
        <div className="mt-6">
          {result.status !== "ready" ? (
            <ShopState kind={result.status} />
          ) : result.data.items.length === 0 ? (
            <p className="rounded-lg bg-[#f3efe9] px-6 py-12 text-center text-sm text-[#6b6863]">
              {t("empty")}
            </p>
          ) : (
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {result.data.items.map((live) => (
                <li key={live.streamId}>
                  <article className="overflow-hidden rounded-lg bg-[#f3efe9]">
                    <Link href={`/live/${live.streamId}`} className="block">
                      <div className="relative aspect-video bg-[#ece5da]">
                        {/* eslint-disable-next-line @next/next/no-img-element -- ảnh bìa từ URL người bán tải lên. */}
                        <img
                          src={live.coverImageUrl}
                          alt=""
                          loading="lazy"
                          className="size-full object-cover"
                        />
                        <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-[#d92d20] px-2.5 py-1 text-xs font-semibold text-white">
                          <Radio aria-hidden className="size-3" />
                          {t("live")}
                        </span>
                        <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-xs text-white">
                          <Users aria-hidden className="size-3" />
                          {t("viewers", { count: live.viewerCount })}
                        </span>
                      </div>
                      <h2 className="line-clamp-2 px-4 pt-3 font-semibold text-[#252821]">
                        {live.title}
                      </h2>
                    </Link>
                    <Link
                      href={liveStoreHref(live.store)}
                      className="block px-4 pt-1 pb-4 text-sm text-[#247456] hover:underline"
                    >
                      {live.store.name}
                    </Link>
                  </article>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </AnhaStorefront>
  )
}
