"use client"

import {
  usePublicLivestreamsCreateLivestreamComment,
  usePublicLivestreamsGetLivestream,
} from "@shared/api-client/shop"
import { useLiveCommentStream } from "@shared/ui/hooks/use-live-comment-stream"
import { Pin, Radio, Send, Users } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { toast } from "sonner"

import { readEngageError } from "@/components/engage/engage-helpers"
import { useEngageErrorText } from "@/components/engage/engage-ui"
import { formatVnd } from "@/components/shop/shop-helpers"
import { Link } from "@/i18n/navigation"

import {
  COMMENT_MAX,
  DETAIL_POLL_MS,
  commentText,
  liveCommentStreamUrl,
  liveProductHref,
  liveStoreHref,
  type LiveComment,
  type LiveProduct,
  type PublicLivestream,
} from "./live-helpers"
import { FeedLayout, StoreBadge } from "./feed-layout"
import { LivePlayer } from "./live-player"
import { ProductRow, ProductThumb } from "./live-product-row"

/**
 * Trang xem livestream: trình phát WebRTC, sản phẩm đang ghim, danh sách sản phẩm và
 * bình luận. Trạng thái phiên, lượt xem và bình luận làm mới bằng polling.
 */
export function LiveWatch({
  initial,
  signedIn,
  nav,
}: {
  initial: PublicLivestream
  signedIn: boolean
  nav?: ReactNode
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
  const pinnedId = live.pinnedProduct?.productId
  const others = live.products.filter(
    (product) => product.productId !== pinnedId
  )

  return (
    <FeedLayout
      nav={nav}
      player={
        <div className="relative">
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
              <p className="relative px-6 text-lg font-semibold">
                {t("ended")}
              </p>
            </div>
          )}
          <div className="pointer-events-none absolute top-3 left-3 flex gap-2 text-xs font-semibold text-white">
            {live.status === "DangPhat" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#d92d20] px-2.5 py-1">
                <Radio aria-hidden className="size-3" />
                {t("live")}
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1">
              <Users aria-hidden className="size-3" />
              {t("viewers", { count: live.viewerCount })}
            </span>
          </div>
        </div>
      }
      info={
        <>
          <h1 className="text-2xl font-semibold text-[#252821]">
            {live.title}
          </h1>
          <Link
            href={liveStoreHref(live.store)}
            className="mt-2 inline-block text-sm font-semibold text-[#252821] hover:text-[#247456]"
          >
            <StoreBadge name={live.store.name} imageUrl={live.store.imageUrl} />
          </Link>
        </>
      }
      side={
        <>
          <Comments live={live} signedIn={signedIn} />
          <section aria-labelledby="live-products">
            <h2 id="live-products" className="font-semibold text-[#252821]">
              {t("products")}
            </h2>
            {live.products.length === 0 ? (
              <p className="mt-2 text-sm text-[#6b6863]">{t("noProducts")}</p>
            ) : (
              <ul className="mt-3 grid gap-3">
                {live.pinnedProduct && (
                  <li>
                    <PinnedProduct product={live.pinnedProduct} />
                  </li>
                )}
                {others.map((product) => (
                  <li key={product.productId}>
                    <ProductRow product={product} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      }
    />
  )
}

function PinnedProduct({ product }: { product: LiveProduct }) {
  const t = useTranslations("live.watch")
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-lg border border-[#65be9c] bg-[#e3efe8] p-3">
      <ProductThumb product={product} />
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
  const [draft, setDraft] = useState("")
  const list = useRef<HTMLOListElement>(null)
  // Bình luận đẩy qua SSE khi phiên đang phát; máy chủ báo end thì đóng khung nhập.
  const stream = useLiveCommentStream<LiveComment>(
    live.status === "DangPhat" ? liveCommentStreamUrl(live.streamId) : null
  )
  const comments = stream.comments
  const open = live.status === "DangPhat" && stream.status !== "ended"
  useEffect(() => {
    const element = list.current
    if (element) element.scrollTop = element.scrollHeight
  }, [comments.length])
  const send = usePublicLivestreamsCreateLivestreamComment({
    mutation: {
      onSuccess: (comment) => {
        setDraft("")
        stream.add(comment)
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
      className="flex h-[340px] flex-col rounded-lg bg-[#f3efe9] p-4"
    >
      <h2 id="live-comments" className="font-semibold text-[#252821]">
        {t("title")}
      </h2>
      {comments.length === 0 ? (
        <p className="mt-3 flex-1 text-sm text-[#6b6863]">
          {stream.status === "connecting"
            ? t("loading")
            : stream.status === "error"
              ? t("disconnected")
              : open
                ? t("empty")
                : t("notKept")}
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
