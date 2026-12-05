"use client"

import {
  usePublicLivestreamsCreateLivestreamComment,
  usePublicLivestreamsGetLivestream,
  usePublicLivestreamsListLivestreamComments,
} from "@shared/api-client/shop"
import { mergeComments } from "@shared/ui/lib/live-comments"
import { ImageOff, Pin, Radio, Send, Users } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { readEngageError } from "@/components/engage/engage-helpers"
import { useEngageErrorText } from "@/components/engage/engage-ui"
import { formatVnd } from "@/components/shop/shop-helpers"
import { Link } from "@/i18n/navigation"

import {
  COMMENT_MAX,
  COMMENT_POLL_MS,
  DETAIL_POLL_MS,
  commentText,
  liveProductHref,
  liveStoreHref,
  type LiveComment,
  type LiveProduct,
  type PublicLivestream,
} from "./live-helpers"
import { LivePlayer } from "./live-player"

/**
 * Trang xem livestream: trình phát WebRTC, sản phẩm đang ghim, danh sách sản phẩm và
 * bình luận. Trạng thái phiên, lượt xem và bình luận làm mới bằng polling.
 */
export function LiveWatch({
  initial,
  signedIn,
}: {
  initial: PublicLivestream
  signedIn: boolean
}) {
  const t = useTranslations("live.watch")
  const query = usePublicLivestreamsGetLivestream(initial.streamId, {
    query: {
      initialData: initial,
      refetchInterval: (state) =>
        state.state.data?.status === "DaKetThuc" ? false : DETAIL_POLL_MS,
    },
  })
  const live = query.data
  const playback = live.status === "DangPhat" ? live.playback : null

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-5">
        {playback ? (
          <LivePlayer playback={playback} title={live.title} />
        ) : (
          <div className="relative grid aspect-video place-items-center overflow-hidden rounded-lg bg-[#252821] text-center text-white">
            {/* eslint-disable-next-line @next/next/no-img-element -- ảnh bìa từ URL người bán tải lên. */}
            <img
              src={live.coverImageUrl}
              alt=""
              className="absolute inset-0 size-full object-cover opacity-30"
            />
            <p className="relative px-6 text-lg font-semibold">{t("ended")}</p>
          </div>
        )}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold text-[#252821]">
              {live.title}
            </h1>
            <Link
              href={liveStoreHref(live.store)}
              className="mt-1 inline-block text-sm font-semibold text-[#247456] hover:underline"
            >
              {live.store.name}
            </Link>
          </div>
          <div className="flex items-center gap-3 text-sm">
            {live.status === "DangPhat" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#d92d20] px-2.5 py-1 text-xs font-semibold text-white">
                <Radio aria-hidden className="size-3" />
                {t("live")}
              </span>
            )}
            <span className="inline-flex items-center gap-1 text-[#6b6863]">
              <Users aria-hidden className="size-4" />
              {t("viewers", { count: live.viewerCount })}
            </span>
          </div>
        </div>
        {live.pinnedProduct && <PinnedProduct product={live.pinnedProduct} />}
        <section aria-labelledby="live-products">
          <h2
            id="live-products"
            className="text-lg font-semibold text-[#252821]"
          >
            {t("products")}
          </h2>
          {live.products.length === 0 ? (
            <p className="mt-2 text-sm text-[#6b6863]">{t("noProducts")}</p>
          ) : (
            <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {live.products.map((product) => (
                <li key={product.productId}>
                  <ProductRow product={product} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <Comments live={live} signedIn={signedIn} />
    </div>
  )
}

function Thumb({ product }: { product: LiveProduct }) {
  return (
    <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded bg-[#ece5da] text-[#9a948c]">
      {product.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- ảnh sản phẩm từ URL lưu trữ.
        <img src={product.imageUrl} alt="" className="size-full object-cover" />
      ) : (
        <ImageOff aria-hidden className="size-5" strokeWidth={1.5} />
      )}
    </div>
  )
}

function ProductRow({ product }: { product: LiveProduct }) {
  const t = useTranslations("live.watch")
  return (
    <Link
      href={liveProductHref(product)}
      className="flex items-center gap-3 rounded-lg bg-[#f3efe9] p-2 hover:bg-[#ece5da]"
    >
      <Thumb product={product} />
      <span className="min-w-0">
        <span className="line-clamp-2 text-sm font-medium text-[#252821]">
          {product.name}
        </span>
        <span className="text-sm font-semibold text-[#247456]">
          {product.minPrice
            ? t("fromPrice", { price: formatVnd(product.minPrice) })
            : t("noPrice")}
        </span>
      </span>
    </Link>
  )
}

function PinnedProduct({ product }: { product: LiveProduct }) {
  const t = useTranslations("live.watch")
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-lg border border-[#65be9c] bg-[#e3efe8] p-3">
      <Thumb product={product} />
      <div className="min-w-0 flex-1">
        <p className="inline-flex items-center gap-1 text-xs font-semibold text-[#247456]">
          <Pin aria-hidden className="size-3" />
          {t("pinned")}
        </p>
        <p className="truncate font-semibold text-[#252821]">{product.name}</p>
        {product.minPrice && (
          <p className="text-sm font-semibold text-[#163a2d]">
            {t("fromPrice", { price: formatVnd(product.minPrice) })}
          </p>
        )}
      </div>
      <Link
        href={liveProductHref(product)}
        className="inline-flex h-10 items-center rounded-full bg-[#65be9c] px-5 text-sm font-semibold text-[#163a2d] hover:bg-[#57b08e]"
      >
        {t("buy")}
      </Link>
    </div>
  )
}

function Comments({
  live,
  signedIn,
}: {
  live: PublicLivestream
  signedIn: boolean
}) {
  const t = useTranslations("live.comments")
  const format = useFormatter()
  const errorText = useEngageErrorText()
  const [comments, setComments] = useState<LiveComment[]>([])
  const [draft, setDraft] = useState("")
  const list = useRef<HTMLOListElement>(null)
  const last = comments.at(-1)?.commentId
  const open = live.status === "DangPhat"
  const query = usePublicLivestreamsListLivestreamComments(
    live.streamId,
    last ? { after: last } : undefined,
    { query: { refetchInterval: open ? COMMENT_POLL_MS : false } }
  )
  const data = query.data
  // Gộp trang mới (polling theo after) vào danh sách đang hiển thị.
  const [merged, setMerged] = useState<typeof data>()
  if (data && data !== merged) {
    setMerged(data)
    if (data.items.length)
      setComments((prev) => mergeComments(prev, data.items))
  }
  useEffect(() => {
    const element = list.current
    if (element) element.scrollTop = element.scrollHeight
  }, [comments.length])
  const send = usePublicLivestreamsCreateLivestreamComment({
    mutation: {
      onSuccess: (comment) => {
        setDraft("")
        setComments((prev) => mergeComments(prev, [comment]))
      },
      onError: (error) => {
        if (readEngageError(error).kind === "unauthorized") return
        toast.error(errorText(error, t("failed")))
      },
    },
  })
  const text = commentText(draft)

  return (
    <section
      aria-labelledby="live-comments"
      className="flex flex-col rounded-lg bg-[#f3efe9] p-4 lg:h-[640px]"
    >
      <h2 id="live-comments" className="text-lg font-semibold text-[#252821]">
        {t("title")}
      </h2>
      {comments.length === 0 ? (
        <p className="mt-3 flex-1 text-sm text-[#6b6863]">
          {query.isPending ? t("loading") : t("empty")}
        </p>
      ) : (
        <ol
          ref={list}
          aria-live="polite"
          className="mt-3 min-h-0 flex-1 space-y-2 overflow-y-auto pr-1"
        >
          {comments.map((comment) => (
            <li key={comment.commentId} className="text-sm">
              <span className="font-semibold text-[#252821]">
                {comment.authorName}
              </span>{" "}
              <span className="text-[#252821]">{comment.content}</span>{" "}
              <time
                dateTime={comment.createdAt}
                className="text-xs text-[#9a948c]"
              >
                {format.dateTime(new Date(comment.createdAt), {
                  timeStyle: "short",
                })}
              </time>
            </li>
          ))}
        </ol>
      )}
      {!open ? (
        <p className="mt-3 text-sm text-[#6b6863]">{t("closed")}</p>
      ) : signedIn ? (
        <form
          method="post"
          className="mt-3 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (text)
              send.mutate({ streamId: live.streamId, data: { content: text } })
          }}
        >
          <input
            value={draft}
            maxLength={COMMENT_MAX}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={t("placeholder")}
            aria-label={t("placeholder")}
            className="h-10 min-w-0 flex-1 rounded-full border border-[#d8ccbe] bg-white px-4 text-sm outline-none focus-visible:border-[#247456]"
          />
          <button
            type="submit"
            disabled={!text || send.isPending}
            aria-label={t("send")}
            className="grid size-10 shrink-0 place-items-center rounded-full bg-[#65be9c] text-[#163a2d] hover:bg-[#57b08e] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send aria-hidden className="size-4" />
          </button>
        </form>
      ) : (
        <p className="mt-3 text-sm text-[#6b6863]">
          <Link
            href={`/login?next=${encodeURIComponent(`/live/${live.streamId}`)}`}
            className="font-semibold text-[#247456] hover:underline"
          >
            {t("login")}
          </Link>{" "}
          {t("loginHint")}
        </p>
      )}
    </section>
  )
}
