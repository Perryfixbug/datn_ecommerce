"use client"

import * as React from "react"
import { ChevronLeft, ChevronRight, PlayCircle } from "lucide-react"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@shared/ui/components/dialog"
import { cn } from "@shared/ui/lib/utils"

/**
 * Chuỗi hiển thị của thư viện ảnh/video. Mặc định tiếng Việt; app truyền bản
 * dịch qua prop `messages` khi cần. Chỗ giữ chỗ: `{index}`, `{count}`.
 */
interface MediaGalleryMessages {
  item: string
  viewerDescription: string
  previous: string
  next: string
  position: string
}

const defaultMessages: MediaGalleryMessages = {
  item: "Tệp {index}",
  viewerDescription: "Xem ảnh hoặc video phóng to.",
  previous: "Tệp trước",
  next: "Tệp sau",
  position: "{index}/{count}",
}

function fill(template: string, values: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match
  )
}

/** Đường dẫn trỏ tới video (theo đuôi tệp hoặc thư mục video của Cloudinary). */
export function isVideoMediaUrl(url: string) {
  return (
    /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(url) || /\/video\/upload\//.test(url)
  )
}

/** Chỉ hiển thị http(s) và đường dẫn nội bộ; bỏ qua giá trị khác. */
export function isDisplayableMediaUrl(url: string) {
  return /^https?:\/\//i.test(url) || /^\/(?!\/)/.test(url)
}

export interface MediaGalleryProps {
  urls: readonly string[]
  messages?: Partial<MediaGalleryMessages>
  /** Kích thước cạnh ảnh thu nhỏ (px). */
  size?: number
  className?: string
}

/**
 * Hiển thị ảnh/video dưới dạng ảnh thu nhỏ; bấm vào thì phóng to ngay trên
 * trang. Không in đường dẫn, không mở tab mới tới tệp gốc.
 */
export function MediaGallery({
  urls,
  messages,
  size = 72,
  className,
}: MediaGalleryProps) {
  const text = { ...defaultMessages, ...messages }
  const items = urls.filter(isDisplayableMediaUrl)
  const [open, setOpen] = React.useState<number | null>(null)

  if (!items.length) return null
  const current = open === null ? undefined : items[open]

  return (
    <>
      <ul className={cn("flex flex-wrap gap-2", className)}>
        {items.map((url, index) => {
          const label = fill(text.item, { index: index + 1 })
          return (
            <li key={`${url}-${index}`}>
              <button
                type="button"
                aria-label={label}
                onClick={() => setOpen(index)}
                className="relative block overflow-hidden rounded-md border border-[#ddd5cb] bg-[#f3efe9] transition-colors outline-none hover:border-[#247456] focus-visible:ring-2 focus-visible:ring-[#247456]/30"
                style={{ width: size, height: size }}
              >
                {isVideoMediaUrl(url) ? (
                  <>
                    <video
                      src={url}
                      preload="metadata"
                      muted
                      aria-hidden="true"
                      className="size-full object-cover"
                    />
                    <PlayCircle
                      aria-hidden="true"
                      className="absolute inset-0 m-auto size-7 text-white drop-shadow"
                    />
                  </>
                ) : (
                  // URL ngoài bất kỳ (Cloudinary, dữ liệu seed) nên dùng <img>.
                  <img
                    src={url}
                    alt=""
                    loading="lazy"
                    className="size-full object-cover"
                  />
                )}
              </button>
            </li>
          )
        })}
      </ul>
      <Dialog
        open={current !== undefined}
        onOpenChange={(next) => {
          if (!next) setOpen(null)
        }}
      >
        <DialogContent className="sm:max-w-3xl">
          {current !== undefined && open !== null ? (
            <>
              <DialogTitle>{fill(text.item, { index: open + 1 })}</DialogTitle>
              <DialogDescription className="sr-only">
                {text.viewerDescription}
              </DialogDescription>
              <div className="flex max-h-[75vh] items-center justify-center overflow-hidden rounded-md bg-black/5">
                {isVideoMediaUrl(current) ? (
                  <video
                    key={current}
                    src={current}
                    controls
                    preload="metadata"
                    className="max-h-[75vh] w-full bg-black object-contain"
                  />
                ) : (
                  <img
                    src={current}
                    alt={fill(text.item, { index: open + 1 })}
                    className="max-h-[75vh] w-auto object-contain"
                  />
                )}
              </div>
              {items.length > 1 ? (
                <div className="flex items-center justify-between text-sm text-[#5f665f]">
                  <button
                    type="button"
                    aria-label={text.previous}
                    onClick={() =>
                      setOpen((open - 1 + items.length) % items.length)
                    }
                    className="inline-flex size-8 items-center justify-center rounded-md border border-[#ddd5cb] hover:border-[#247456] hover:bg-[#e4efe7]"
                  >
                    <ChevronLeft className="size-4" aria-hidden="true" />
                  </button>
                  <span>
                    {fill(text.position, {
                      index: open + 1,
                      count: items.length,
                    })}
                  </span>
                  <button
                    type="button"
                    aria-label={text.next}
                    onClick={() => setOpen((open + 1) % items.length)}
                    className="inline-flex size-8 items-center justify-center rounded-md border border-[#ddd5cb] hover:border-[#247456] hover:bg-[#e4efe7]"
                  >
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </button>
                </div>
              ) : null}
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  )
}
