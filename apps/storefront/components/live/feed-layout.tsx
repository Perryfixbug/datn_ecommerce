import { ChevronDown, ChevronUp, Link2 } from "lucide-react"
import { useTranslations } from "next-intl"
import type { ReactNode } from "react"

/**
 * Bố cục màn xem theo Figma: trình phát bên trái, cột nút chuyển nội dung, khung bình
 * luận và sản phẩm bên phải; thông tin nằm dưới trình phát. Trên di động xếp dọc.
 */
export function FeedLayout({
  player,
  nav,
  info,
  side,
}: {
  player: ReactNode
  nav?: ReactNode
  info: ReactNode
  side: ReactNode
}) {
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_40px_380px] lg:grid-rows-[auto_1fr]">
      {/* Cuộn chuột trên vùng này chuyển nội dung (xem MediaFeed). */}
      <div data-feed-wheel className="min-w-0 lg:col-start-1 lg:row-start-1">
        {player}
      </div>
      {nav && (
        <div className="flex justify-center gap-3 lg:col-start-2 lg:row-start-1 lg:flex-col lg:self-center">
          {nav}
        </div>
      )}
      <div className="min-w-0 lg:col-start-1 lg:row-start-2">{info}</div>
      <aside className="min-w-0 space-y-5 lg:col-start-3 lg:row-span-2 lg:row-start-1">
        {side}
      </aside>
    </div>
  )
}

/** Hai nút chuyển lên mục trước/xuống mục sau trong feed. */
export function FeedNav({
  onPrev,
  onNext,
  onCopy,
}: {
  onPrev?: () => void
  onNext?: () => void
  /** Sao chép link của mục đang xem. */
  onCopy?: () => void
}) {
  const t = useTranslations("live.feed")
  const button =
    "grid size-10 place-items-center rounded-full bg-[#247456] text-white hover:bg-[#1d5f46] disabled:cursor-not-allowed disabled:bg-[#e6ddd0] disabled:text-[#9a948c]"
  return (
    <>
      <button
        type="button"
        onClick={onPrev}
        disabled={!onPrev}
        aria-label={t("prev")}
        className={button}
      >
        <ChevronUp aria-hidden className="size-5" />
      </button>
      <button
        type="button"
        onClick={onNext}
        disabled={!onNext}
        aria-label={t("next")}
        className={button}
      >
        <ChevronDown aria-hidden className="size-5" />
      </button>
      {onCopy && (
        <button
          type="button"
          onClick={onCopy}
          aria-label={t("copyLink")}
          title={t("copyLink")}
          className="grid size-10 place-items-center rounded-full border border-[#d8ccbe] bg-white text-[#247456] hover:bg-[#f3efe9]"
        >
          <Link2 aria-hidden className="size-5" />
        </button>
      )}
    </>
  )
}

/** Tên gian hàng kèm ảnh đại diện tròn như dưới trình phát trong Figma. */
export function StoreBadge({
  name,
  imageUrl,
}: {
  name: string
  imageUrl: string | null
}) {
  return (
    <span className="inline-flex items-center gap-2">
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- ảnh gian hàng từ URL người bán tải lên.
        <img
          src={imageUrl}
          alt=""
          className="size-7 rounded-full object-cover"
        />
      ) : (
        <span
          aria-hidden
          className="grid size-7 place-items-center rounded-full bg-[#e3efe8] text-xs font-semibold text-[#247456]"
        >
          {name.slice(0, 1).toUpperCase()}
        </span>
      )}
      {name}
    </span>
  )
}
