"use client"

import { useFormatter, useTranslations } from "next-intl"
import type { ReactNode } from "react"

import { FeedLayout, StoreBadge } from "@/components/live/feed-layout"
import { liveStoreHref } from "@/components/live/live-helpers"
import { ProductRow } from "@/components/live/live-product-row"
import { Link } from "@/i18n/navigation"

import type { PublicShortVideo } from "./video-helpers"
import { VideoPlayer } from "./video-player"

/** C-071: một video ngắn trong feed: trình phát, gian hàng, mô tả và sản phẩm gắn kèm. */
export function VideoWatch({
  video,
  nav,
}: {
  video: PublicShortVideo
  nav?: ReactNode
}) {
  const t = useTranslations("live.videos")
  const format = useFormatter()
  return (
    <FeedLayout
      nav={nav}
      player={
        <VideoPlayer
          src={video.videoUrl}
          poster={video.coverImageUrl}
          title={video.title}
        />
      }
      info={
        <>
          <h1 className="text-2xl font-semibold text-[#252821]">
            {video.title}
          </h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-2 text-sm text-[#6b6863]">
            <Link
              href={liveStoreHref(video.store)}
              className="font-semibold text-[#252821] hover:text-[#247456]"
            >
              <StoreBadge
                name={video.store.name}
                imageUrl={video.store.imageUrl}
              />
            </Link>
            <span aria-hidden>·</span>
            {t("postedAt", {
              date: format.dateTime(new Date(video.createdAt), {
                dateStyle: "medium",
              }),
            })}
          </p>
          {video.caption && (
            <p className="mt-3 text-sm whitespace-pre-line text-[#3d3f38]">
              {video.caption}
            </p>
          )}
        </>
      }
      side={
        <section
          aria-labelledby="video-products"
          className="rounded-lg bg-[#f3efe9] p-4"
        >
          <h2 id="video-products" className="font-semibold text-[#252821]">
            {t("products")}
          </h2>
          {video.products.length === 0 ? (
            <p className="mt-2 text-sm text-[#6b6863]">{t("noProducts")}</p>
          ) : (
            <ul className="mt-3 grid gap-3">
              {video.products.map((product) => (
                <li key={product.productId}>
                  <ProductRow product={product} />
                </li>
              ))}
            </ul>
          )}
        </section>
      }
    />
  )
}
