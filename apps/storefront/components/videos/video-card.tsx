import { Play } from "lucide-react"

import { liveStoreHref } from "@/components/live/live-helpers"
import { Link } from "@/i18n/navigation"

import type { PublicShortVideo } from "./video-helpers"

/** Thẻ video dọc 9:16: ảnh bìa, tiêu đề và gian hàng. */
export function VideoCard({
  video,
  showStore = true,
}: {
  video: PublicShortVideo
  showStore?: boolean
}) {
  return (
    <article className="overflow-hidden rounded-lg bg-[#f3efe9]">
      <Link href={`/videos/${video.videoId}`} className="group block">
        <div className="relative aspect-[9/16] bg-[#ece5da]">
          {/* eslint-disable-next-line @next/next/no-img-element -- ảnh bìa từ URL người bán tải lên. */}
          <img
            src={video.coverImageUrl}
            alt=""
            loading="lazy"
            className="size-full object-cover"
          />
          <span className="absolute inset-0 grid place-items-center bg-black/0 transition-colors group-hover:bg-black/15">
            <span className="grid size-12 place-items-center rounded-full bg-black/55 text-white">
              <Play aria-hidden className="ml-0.5 size-5 fill-current" />
            </span>
          </span>
        </div>
        <h3 className="line-clamp-2 px-3 pt-2.5 text-sm font-semibold text-[#252821]">
          {video.title}
        </h3>
      </Link>
      {showStore ? (
        <Link
          href={liveStoreHref(video.store)}
          className="block truncate px-3 pt-0.5 pb-3 text-xs text-[#247456] hover:underline"
        >
          {video.store.name}
        </Link>
      ) : (
        <div className="pb-3" />
      )}
    </article>
  )
}
