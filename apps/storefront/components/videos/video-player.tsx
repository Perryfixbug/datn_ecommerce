"use client"

import { useTranslations } from "next-intl"
import { useState } from "react"

/**
 * Trình phát video ngắn bằng thẻ video gốc. Video ngoài nguồn trình duyệt cho phép
 * (CSP) hoặc định dạng không hỗ trợ thì báo lỗi kèm liên kết mở trực tiếp.
 */
export function VideoPlayer({
  src,
  poster,
  title,
}: {
  src: string
  poster: string
  title: string
}) {
  const t = useTranslations("live.videos")
  const [failed, setFailed] = useState(false)
  return (
    <div className="relative aspect-video overflow-hidden rounded-lg bg-black">
      <video
        src={src}
        poster={poster}
        controls
        autoPlay
        muted
        playsInline
        preload="metadata"
        aria-label={title}
        onError={() => setFailed(true)}
        className="size-full object-contain"
      />
      {failed && (
        <div
          role="alert"
          className="absolute inset-0 grid place-content-center gap-3 bg-black/75 px-6 text-center text-sm text-white"
        >
          <p>{t("playError")}</p>
          <a
            href={src}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[#9fdcc2] underline"
          >
            {t("openVideo")}
          </a>
        </div>
      )}
    </div>
  )
}
