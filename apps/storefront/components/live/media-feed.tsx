"use client"

import {
  publicShortVideosListShortVideos,
  usePublicLivestreamsGetLivestream,
} from "@shared/api-client/shop"
import { Play, Radio } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react"
import { toast } from "sonner"

import { VIDEO_PAGE_SIZE } from "@/components/videos/video-helpers"
import { VideoWatch } from "@/components/videos/video-watch"
import { Link, getPathname } from "@/i18n/navigation"

import {
  PREFETCH_AHEAD,
  feedHref,
  feedKey,
  isLiveDetail,
  mergeVideos,
  readSeen,
  seenStorageKey,
  suggestedVideos,
  unseenItems,
  weightedShuffle,
  wheelStep,
  writeSeen,
  type FeedItem,
} from "./feed-helpers"
import { FeedNav } from "./feed-layout"
import { LiveWatch } from "./live-watch"

/** Khoảng nghỉ giữa hai lần chuyển bằng cuộn chuột để một cú cuộn chỉ đi một mục. */
const WHEEL_COOLDOWN_MS = 700

const noSubscribe = () => () => undefined

/**
 * Feed "Livestream & Video" theo Figma. Thứ tự ngẫu nhiên, livestream ưu tiên gấp 5 lần
 * video; mục đã xem (lưu localStorage) không hiện lại cho tới khi hết một lượt thì trộn
 * lượt mới. Chuyển mục bằng nút lên/xuống, cuộn chuột trên trình phát hoặc phím mũi
 * tên; URL đổi theo mục đang xem và có nút sao chép link.
 */
export function MediaFeed({
  pool: initialPool,
  start,
  nextCursor,
  storeId,
  signedIn,
}: {
  /** Mọi mục đã biết: phiên đang phát và trang video đầu. */
  pool: FeedItem[]
  /** Mục mở từ URL, luôn hiện đầu tiên. */
  start?: FeedItem
  nextCursor: string | null
  storeId?: string
  signedIn: boolean
}) {
  const locale = useLocale()
  const t = useTranslations("live.feed")
  // Thứ tự phụ thuộc localStorage và số ngẫu nhiên nên chỉ dựng sau khi mount; trước đó
  // chỉ hiện mục mở từ URL (nếu có) để HTML máy chủ và trình duyệt khớp nhau.
  const [items, setItems] = useState<FeedItem[]>(start ? [start] : [])
  const [index, setIndex] = useState(0)
  const [cursor, setCursor] = useState(nextCursor)
  const pool = useRef(initialPool)
  // false khi render trên máy chủ và lúc hydrate, true sau đó.
  const ready = useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false
  )
  const seen = useRef<Set<string> | null>(null)
  const storageKey = seenStorageKey(storeId)
  const seenKeys = useCallback(() => {
    seen.current ??= readSeen(storageKey)
    return seen.current
  }, [storageKey])
  const loading = useRef(false)
  const root = useRef<HTMLDivElement>(null)
  const current = items[index]

  // Ghi nhớ mục đang xem để lần sau không gặp lại trong cùng lượt.
  useEffect(() => {
    if (!ready || !current) return
    const keys = seenKeys()
    // Xóa rồi thêm lại để mục vừa xem nằm cuối, không bị cắt khi vượt giới hạn.
    keys.delete(feedKey(current))
    keys.add(feedKey(current))
    writeSeen(storageKey, keys)
  }, [ready, current, storageKey, seenKeys])

  // Gần hết phần đã xếp thì nối thêm: mục chưa xem, rồi trang video tiếp theo, cuối cùng
  // là lượt mới khi đã xem hết mọi mục.
  useEffect(() => {
    if (!ready || loading.current || index < items.length - PREFETCH_AHEAD)
      return
    const ahead = new Set(items.slice(index).map(feedKey))
    const fresh = unseenItems(pool.current, ahead, seenKeys())
    if (fresh.length > 0) {
      setItems((prev) => [...prev, ...weightedShuffle(fresh)])
      return
    }
    if (cursor) {
      loading.current = true
      publicShortVideosListShortVideos({
        cursor,
        storeId,
        limit: VIDEO_PAGE_SIZE,
      })
        .then((page) => {
          // Tắt cờ trước khi đổi cursor để effect chạy lại nối được video mới.
          loading.current = false
          pool.current = mergeVideos(pool.current, page.items)
          setCursor(page.nextCursor)
        })
        // Lỗi tải trang sau không chặn các mục đã có; coi như đã hết video.
        .catch(() => {
          loading.current = false
          setCursor(null)
        })
      return
    }
    // Chỉ mở lượt mới khi đã tới mục cuối, để không xóa lịch sử xem quá sớm.
    if (index < items.length - 1) return
    const again = pool.current.filter((item) => !ahead.has(feedKey(item)))
    if (again.length === 0) return
    // Lượt mới bắt đầu từ mục đang xem: giữ nó là đã xem, các mục còn lại xếp sau.
    seen.current = new Set(items[index] ? [feedKey(items[index])] : [])
    writeSeen(storageKey, seen.current)
    setItems((prev) => [...prev, ...weightedShuffle(again)])
  }, [ready, cursor, index, items, storeId, storageKey, seenKeys])

  const go = useCallback(
    (target: number, scroll = false) => {
      const item = items[target]
      if (!item || target === index) return
      setIndex(target)
      // Đổi URL tại chỗ, không tải lại trang.
      window.history.replaceState(
        null,
        "",
        getPathname({ href: feedHref(item), locale })
      )
      if (scroll) root.current?.scrollIntoView({ block: "start" })
    },
    [items, index, locale]
  )
  const step = useCallback((delta: number) => go(index + delta), [go, index])

  // Cuộn chuột trên trình phát và phím mũi tên lên/xuống.
  useEffect(() => {
    const element = root.current
    if (!element) return
    let last = 0
    const onWheel = (event: WheelEvent) => {
      const target = event.target instanceof Element ? event.target : null
      if (!target?.closest("[data-feed-wheel]")) return
      event.preventDefault()
      const direction = wheelStep(event.deltaY)
      const now = Date.now()
      if (!direction || now - last < WHEEL_COOLDOWN_MS) return
      last = now
      step(direction)
    }
    const onKey = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest("input, textarea, select, video, [contenteditable]"))
        return
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault()
        step(event.key === "ArrowDown" ? 1 : -1)
      }
    }
    element.addEventListener("wheel", onWheel, { passive: false })
    window.addEventListener("keydown", onKey)
    return () => {
      element.removeEventListener("wheel", onWheel)
      window.removeEventListener("keydown", onKey)
    }
  }, [step, current])

  if (!current)
    return (
      <div
        ref={root}
        className="anha-shop-width grid gap-5 py-8 lg:grid-cols-[minmax(0,1fr)_40px_380px]"
      >
        <p
          role="status"
          className="grid aspect-video place-items-center rounded-lg bg-[#f3efe9] text-sm text-[#6b6863]"
        >
          {t("loading")}
        </p>
      </div>
    )

  const copyLink = () => {
    const url = new URL(
      getPathname({ href: feedHref(current), locale }),
      window.location.origin
    ).toString()
    navigator.clipboard
      .writeText(url)
      .then(() => toast.success(t("copied")))
      .catch(() => toast.error(t("copyFailed")))
  }
  const nav = (
    <FeedNav
      onPrev={index > 0 ? () => step(-1) : undefined}
      onNext={index < items.length - 1 ? () => step(1) : undefined}
      onCopy={copyLink}
    />
  )

  return (
    <>
      <div ref={root} className="anha-shop-width scroll-mt-28 py-8">
        {current.kind === "live" ? (
          <FeedLive
            key={feedKey(current)}
            item={current}
            signedIn={signedIn}
            nav={nav}
          />
        ) : (
          <VideoWatch key={feedKey(current)} video={current.video} nav={nav} />
        )}
      </div>
      <Suggestions items={items} index={index} onPick={(at) => go(at, true)} />
    </>
  )
}

/** Phiên live trong feed: danh sách chỉ có tóm tắt nên tải chi tiết (luồng phát) khi mở. */
function FeedLive({
  item,
  signedIn,
  nav,
}: {
  item: Extract<FeedItem, { kind: "live" }>
  signedIn: boolean
  nav: ReactNode
}) {
  const t = useTranslations("live.feed")
  const detail = isLiveDetail(item.live) ? item.live : undefined
  const query = usePublicLivestreamsGetLivestream(item.id, {
    query: { enabled: !detail },
  })
  const live = detail ?? query.data
  if (live) return <LiveWatch initial={live} signedIn={signedIn} nav={nav} />
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_40px_380px]">
      <div className="relative grid aspect-video place-items-center overflow-hidden rounded-lg bg-[#252821] text-center text-sm text-white">
        {/* eslint-disable-next-line @next/next/no-img-element -- ảnh bìa từ URL người bán tải lên. */}
        <img
          src={item.live.coverImageUrl}
          alt=""
          className="absolute inset-0 size-full object-cover opacity-30"
        />
        <p role={query.isError ? "alert" : "status"} className="relative px-6">
          {query.isError ? t("loadFailed") : t("loading")}
        </p>
      </div>
      <div className="flex justify-center gap-3 lg:flex-col lg:self-center">
        {nav}
      </div>
    </div>
  )
}

/** Mục "Mẹo hay": video sắp tới trong feed, bấm để chuyển ngay tới video đó. */
function Suggestions({
  items,
  index,
  onPick,
}: {
  items: FeedItem[]
  index: number
  onPick: (index: number) => void
}) {
  const t = useTranslations("live.feed")
  const picks = suggestedVideos(items, index)
  if (picks.length === 0) return null
  return (
    <section aria-labelledby="feed-suggested" className="bg-[#f1e9dd] py-10">
      <div className="anha-shop-width">
        <h2
          id="feed-suggested"
          className="text-center font-[family-name:var(--font-anha-serif)] text-[28px] font-semibold text-[#252821]"
        >
          {t("suggested")}
        </h2>
        <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {picks.map(({ item, index: at }) =>
            item.kind === "video" ? (
              <li key={`${feedKey(item)}-${at}`}>
                <Link
                  href={feedHref(item)}
                  onClick={(event) => {
                    event.preventDefault()
                    onPick(at)
                  }}
                  className="group block overflow-hidden rounded-lg bg-[#fbf9f6]"
                >
                  <div className="relative aspect-video bg-[#ece5da]">
                    {/* eslint-disable-next-line @next/next/no-img-element -- ảnh bìa từ URL người bán tải lên. */}
                    <img
                      src={item.video.coverImageUrl}
                      alt=""
                      loading="lazy"
                      className="size-full object-cover"
                    />
                    <span className="absolute inset-0 grid place-items-center bg-black/0 transition-colors group-hover:bg-black/15">
                      <span className="grid size-11 place-items-center rounded-full bg-black/55 text-white">
                        <Play
                          aria-hidden
                          className="ml-0.5 size-5 fill-current"
                        />
                      </span>
                    </span>
                  </div>
                  <div className="px-4 py-3">
                    <h3 className="line-clamp-2 text-sm font-semibold text-[#252821]">
                      {item.video.title}
                    </h3>
                    <p className="mt-0.5 truncate text-xs text-[#6b6863]">
                      {item.video.store.name}
                    </p>
                  </div>
                </Link>
              </li>
            ) : null
          )}
        </ul>
      </div>
    </section>
  )
}

/** Trạng thái feed rỗng: chưa có phiên đang phát và chưa có video. */
export function FeedEmpty() {
  const t = useTranslations("live.feed")
  return (
    <div className="anha-shop-width py-10">
      <p className="flex items-center justify-center gap-2 rounded-lg bg-[#f3efe9] px-6 py-12 text-center text-sm text-[#6b6863]">
        <Radio aria-hidden className="size-4" />
        {t("empty")}
      </p>
    </div>
  )
}
