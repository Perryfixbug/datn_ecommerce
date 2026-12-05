"use client"

import {
  getSellerLivestreamsGetLivestreamQueryKey,
  getSellerLivestreamsListQueryKey,
  useSellerLivestreamsEnd,
  useSellerLivestreamsGetIngest,
  useSellerLivestreamsGetLivestream,
  useSellerLivestreamsHideComment,
  useSellerLivestreamsListComments,
  useSellerLivestreamsSetProducts,
  useSellerLivestreamsStart,
} from "@shared/api-client/shop"
import { mergeComments } from "@shared/ui/lib/live-comments"
import { cn } from "@shared/ui/lib/utils"
import { useQueryClient } from "@tanstack/react-query"
import {
  ChevronLeft,
  Copy,
  Eye,
  EyeOff,
  EyeOff as HideIcon,
  Loader2,
  Pin,
  PinOff,
  Plus,
  Radio,
  Square,
  Trash2,
  Users,
} from "lucide-react"
import { useTranslations } from "next-intl"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { Link } from "@/i18n/navigation"

import {
  getSellerErrorInfo,
  sellerHref,
  toggleLimited,
} from "../seller/seller-helpers"
import {
  SellerQueryError,
  useSellerMutationErrorMessage,
} from "../seller/seller-query-state"
import {
  SellerBadge,
  SellerCard,
  SellerNotice,
  SellerPageHeader,
  sellerButton,
  sellerField,
} from "../seller/seller-ui"
import { CardLoading, ConfirmDialog, EmptyState, StoreGate } from "./growth-ui"
import { CameraBroadcast } from "./livestream-camera"
import {
  COMMENT_POLL_MS,
  MAX_LIVE_PRODUCTS,
  ROOM_POLL_MS,
  liveDuration,
  liveStatusTone,
  maskKey,
  nextPinned,
  type LiveComment,
  type Livestream,
  type LivestreamIngest,
} from "./livestream-helpers"
import { ProductPicker, type ProductLabel } from "./video-form"

/** Số lần thử gọi "bắt đầu" sau khi camera đã đẩy luồng (máy chủ media cần vài giây để nhận). */
const START_RETRIES = 5
const START_RETRY_MS = 3000

export function SellerLivestreamRoom({ streamId }: { streamId: string }) {
  const t = useTranslations("sellerGrowth.livestreamRoom")
  return (
    <StoreGate title={t("title")}>
      {(store) => <RoomLoader storeId={store.storeId} streamId={streamId} />}
    </StoreGate>
  )
}

function RoomLoader({
  storeId,
  streamId,
}: {
  storeId: string
  streamId: string
}) {
  const query = useSellerLivestreamsGetLivestream(storeId, streamId, {
    query: {
      refetchInterval: (state) =>
        state.state.data?.status === "DaKetThuc" ? false : ROOM_POLL_MS,
    },
  })
  if (query.isPending) return <CardLoading rows={3} />
  if (query.isError)
    return (
      <SellerQueryError error={query.error} onRetry={() => query.refetch()} />
    )
  return <Room storeId={storeId} live={query.data} />
}

function Room({ storeId, live }: { storeId: string; live: Livestream }) {
  const t = useTranslations("sellerGrowth.livestreamRoom")
  const queryClient = useQueryClient()
  const mutationError = useSellerMutationErrorMessage()
  const [confirmEnd, setConfirmEnd] = useState(false)
  const [startError, setStartError] = useState<string>()
  const retries = useRef(0)
  const ended = live.status === "DaKetThuc"
  const ingest = useSellerLivestreamsGetIngest(storeId, live.streamId, {
    query: { enabled: !ended, staleTime: Infinity, retry: false },
  })

  const save = async (next: Livestream) => {
    queryClient.setQueryData(
      getSellerLivestreamsGetLivestreamQueryKey(storeId, next.streamId),
      next
    )
    await queryClient.invalidateQueries({
      queryKey: getSellerLivestreamsListQueryKey(storeId),
    })
  }
  const start = useSellerLivestreamsStart({
    mutation: {
      onSuccess: async (next) => {
        retries.current = 0
        setStartError(undefined)
        await save(next)
        toast.success(t("started"))
      },
      onError: (error) => {
        const info = getSellerErrorInfo(error)
        // Camera vừa phát: máy chủ media có thể chưa nhận luồng, thử lại vài lần.
        if (
          info.code === "STREAM_NOT_RECEIVED" &&
          live.source === "Camera" &&
          retries.current < START_RETRIES
        ) {
          retries.current += 1
          window.setTimeout(
            () => start.mutate({ storeId, streamId: live.streamId }),
            START_RETRY_MS
          )
          return
        }
        retries.current = 0
        setStartError(mutationError(error, t("startFailed")))
      },
    },
  })
  const end = useSellerLivestreamsEnd({
    mutation: {
      onSuccess: async (next) => {
        setConfirmEnd(false)
        await save(next)
        toast.success(t("endedToast"))
      },
      onError: (error) => toast.error(mutationError(error, t("endFailed"))),
    },
  })
  const duration = liveDuration(live.startedAt, live.endedAt)

  return (
    <section className="space-y-6">
      <Link
        href={sellerHref("/livestreams")}
        className="inline-flex items-center gap-1 text-sm font-semibold text-[#247456] hover:underline"
      >
        <ChevronLeft size={16} aria-hidden />
        {t("back")}
      </Link>
      <SellerPageHeader
        title={live.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <SellerBadge tone={liveStatusTone(live.status)}>
              {t(`status.${live.status}`)}
            </SellerBadge>
            <span>{t(`source.${live.source}`)}</span>
            <span className="inline-flex items-center gap-1">
              <Users size={14} aria-hidden />
              {t("viewers", { count: live.viewerCount })}
            </span>
            {duration && <span>{t("duration", { value: duration })}</span>}
          </span>
        }
        actions={
          !ended && (
            <button
              type="button"
              className={sellerButton.danger}
              onClick={() => setConfirmEnd(true)}
            >
              <Square size={16} aria-hidden />
              {t("end")}
            </button>
          )
        }
      />

      {ended && (
        <SellerNotice tone="neutral">
          {t("endedNotice", {
            peak: live.peakViewerCount,
            comments: live.commentCount,
          })}
        </SellerNotice>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          {!ended && (
            <SellerCard
              title={t(live.source === "OBS" ? "obs.title" : "camera.title")}
            >
              {ingest.isPending && <CardLoading rows={2} />}
              {ingest.isError && (
                <SellerQueryError
                  error={ingest.error}
                  onRetry={() => ingest.refetch()}
                />
              )}
              {ingest.data &&
                (live.source === "OBS" ? (
                  <ObsPanel
                    ingest={ingest.data}
                    live={live}
                    starting={start.isPending}
                    onStart={() =>
                      start.mutate({ storeId, streamId: live.streamId })
                    }
                  />
                ) : (
                  <CameraBroadcast
                    ingest={ingest.data}
                    ended={ended}
                    onBroadcasting={() => {
                      if (live.status === "ChuanBi")
                        start.mutate({ storeId, streamId: live.streamId })
                    }}
                  />
                ))}
              {startError && (
                <div className="mt-4">
                  <SellerNotice tone="red" role="alert">
                    {startError}
                  </SellerNotice>
                </div>
              )}
            </SellerCard>
          )}
          <ProductsPanel storeId={storeId} live={live} onSaved={save} />
        </div>
        <CommentsPanel storeId={storeId} live={live} />
      </div>

      <ConfirmDialog
        open={confirmEnd}
        onOpenChange={setConfirmEnd}
        title={t("confirmEndTitle")}
        description={t("confirmEndBody")}
        confirmLabel={t("end")}
        pending={end.isPending}
        onConfirm={() => end.mutate({ storeId, streamId: live.streamId })}
      />
    </section>
  )
}

/** Thông tin phát cho OBS: server URL, stream key (ẩn/hiện, sao chép) và cấu hình gợi ý. */
function ObsPanel({
  ingest,
  live,
  starting,
  onStart,
}: {
  ingest: LivestreamIngest
  live: Livestream
  starting: boolean
  onStart: () => void
}) {
  const t = useTranslations("sellerGrowth.livestreamRoom.obs")
  const [reveal, setReveal] = useState(false)
  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      toast.success(t("copied"))
    } catch {
      toast.error(t("copyFailed"))
    }
  }
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <span className={sellerField.label}>{t("server")}</span>
        <div className="flex gap-2">
          <input
            readOnly
            value={ingest.rtmpUrl}
            aria-label={t("server")}
            className={cn(sellerField.input, "font-mono")}
          />
          <button
            type="button"
            className={sellerButton.small}
            onClick={() => void copy(ingest.rtmpUrl)}
          >
            <Copy size={14} aria-hidden />
            {t("copy")}
          </button>
        </div>
      </div>
      <div className="space-y-1.5">
        <span className={sellerField.label}>{t("key")}</span>
        <div className="flex flex-wrap gap-2">
          <input
            readOnly
            value={reveal ? ingest.streamKey : maskKey(ingest.streamKey)}
            aria-label={t("key")}
            className={cn(sellerField.input, "min-w-0 flex-1 font-mono")}
          />
          <button
            type="button"
            className={sellerButton.small}
            aria-pressed={reveal}
            onClick={() => setReveal((value) => !value)}
          >
            {reveal ? (
              <EyeOff size={14} aria-hidden />
            ) : (
              <Eye size={14} aria-hidden />
            )}
            {reveal ? t("hideKey") : t("showKey")}
          </button>
          <button
            type="button"
            className={sellerButton.small}
            onClick={() => void copy(ingest.streamKey)}
          >
            <Copy size={14} aria-hidden />
            {t("copy")}
          </button>
        </div>
        <p className={sellerField.hint}>{t("keyHint")}</p>
      </div>
      <div className="rounded-lg bg-[#fbf8f3] p-4 text-sm">
        <p className="font-semibold">{t("settingsTitle")}</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-[#6b6863]">
          <li>
            {t("settingResolution", {
              width: ingest.width,
              height: ingest.height,
              fps: ingest.maxFramerate,
            })}
          </li>
          <li>{t("settingBitrate", { kbps: ingest.maxBitrateKbps })}</li>
          <li>{t("settingProfile")}</li>
          <li>{t("settingKeyframe")}</li>
        </ul>
      </div>
      {live.status === "ChuanBi" ? (
        <div className="space-y-2">
          <p className="text-sm text-[#6b6863]">{t("startHint")}</p>
          <button
            type="button"
            className={sellerButton.primary}
            disabled={starting}
            onClick={onStart}
          >
            {starting ? (
              <Loader2 size={16} className="animate-spin" aria-hidden />
            ) : (
              <Radio size={16} aria-hidden />
            )}
            {t("start")}
          </button>
        </div>
      ) : (
        <SellerNotice tone="green">{t("onAir")}</SellerNotice>
      )}
    </div>
  )
}

/** S-056: sản phẩm giới thiệu trong phiên, ghim một sản phẩm nổi bật cho người xem. */
function ProductsPanel({
  storeId,
  live,
  onSaved,
}: {
  storeId: string
  live: Livestream
  onSaved: (next: Livestream) => Promise<void>
}) {
  const t = useTranslations("sellerGrowth.livestreamRoom.products")
  const tForm = useTranslations("sellerGrowth.livestreamForm")
  const mutationError = useSellerMutationErrorMessage()
  const [adding, setAdding] = useState(false)
  const ended = live.status === "DaKetThuc"
  const ids = live.products.map((product) => product.productId)
  const labels: Record<string, ProductLabel> = Object.fromEntries(
    live.products.map((product) => [
      product.productId,
      { name: product.name, imageUrl: product.imageUrl },
    ])
  )
  const update = useSellerLivestreamsSetProducts({
    mutation: {
      onSuccess: onSaved,
      onError: (error) => toast.error(mutationError(error, t("failed"))),
    },
  })
  const send = (productIds: string[], pinned: string | null) =>
    update.mutate({
      storeId,
      streamId: live.streamId,
      data: {
        productIds,
        pinnedProductId: pinned && productIds.includes(pinned) ? pinned : null,
      },
    })

  return (
    <SellerCard
      title={t("title")}
      description={t("hint", { count: ids.length, max: MAX_LIVE_PRODUCTS })}
      action={
        !ended && (
          <button
            type="button"
            className={sellerButton.small}
            aria-expanded={adding}
            onClick={() => setAdding((value) => !value)}
          >
            <Plus size={14} aria-hidden />
            {adding ? t("closePicker") : t("add")}
          </button>
        )
      }
    >
      {live.products.length === 0 && <EmptyState>{t("empty")}</EmptyState>}
      {live.products.length > 0 && (
        <ul className="space-y-2">
          {live.products.map((product) => {
            const pinned = live.pinnedProductId === product.productId
            return (
              <li
                key={product.productId}
                className={cn(
                  "flex items-center gap-3 rounded-lg border bg-[#fbf8f3] p-2",
                  pinned ? "border-[#65be9c]" : "border-transparent"
                )}
              >
                <div className="size-12 shrink-0 overflow-hidden rounded bg-[#e9e1d6]">
                  {product.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element -- ảnh sản phẩm từ URL lưu trữ.
                    <img
                      src={product.imageUrl}
                      alt=""
                      className="size-full object-cover"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{product.name}</p>
                  {pinned && (
                    <p className="text-xs font-semibold text-[#247456]">
                      {t("pinned")}
                    </p>
                  )}
                  {product.status !== "Hien" && (
                    <p className="text-xs text-[#b42318]">{t("hidden")}</p>
                  )}
                </div>
                {!ended && (
                  <>
                    <button
                      type="button"
                      className={sellerButton.small}
                      disabled={update.isPending}
                      aria-label={
                        pinned
                          ? t("unpin", { name: product.name })
                          : t("pin", { name: product.name })
                      }
                      onClick={() =>
                        send(
                          ids,
                          nextPinned(live.pinnedProductId, product.productId)
                        )
                      }
                    >
                      {pinned ? (
                        <PinOff size={14} aria-hidden />
                      ) : (
                        <Pin size={14} aria-hidden />
                      )}
                    </button>
                    <button
                      type="button"
                      className={cn(sellerButton.small, "text-[#b42318]")}
                      disabled={update.isPending}
                      aria-label={t("remove", { name: product.name })}
                      onClick={() =>
                        send(
                          ids.filter((id) => id !== product.productId),
                          live.pinnedProductId
                        )
                      }
                    >
                      <Trash2 size={14} aria-hidden />
                    </button>
                  </>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {adding && !ended && (
        <div className="mt-4">
          <ProductPicker
            storeId={storeId}
            idPrefix="live-room"
            max={MAX_LIVE_PRODUCTS}
            selected={ids}
            labels={labels}
            blockedLabel={(status) =>
              status === "Hien"
                ? null
                : tForm(`productBlocked.${status === "Khoa" ? "Khoa" : "An"}`)
            }
            onToggle={(productId) =>
              send(
                toggleLimited(ids, productId, MAX_LIVE_PRODUCTS),
                live.pinnedProductId
              )
            }
          />
        </div>
      )}
    </SellerCard>
  )
}

/** S-057: bình luận thời gian thực (polling), ẩn bình luận vi phạm. */
function CommentsPanel({
  storeId,
  live,
}: {
  storeId: string
  live: Livestream
}) {
  const t = useTranslations("sellerGrowth.livestreamRoom.comments")
  const mutationError = useSellerMutationErrorMessage()
  const [comments, setComments] = useState<LiveComment[]>([])
  const [hidden, setHidden] = useState<Set<string>>(() => new Set())
  const list = useRef<HTMLOListElement>(null)
  const last = comments.at(-1)?.commentId
  const ended = live.status === "DaKetThuc"
  const query = useSellerLivestreamsListComments(
    storeId,
    live.streamId,
    last ? { after: last } : undefined,
    { query: { refetchInterval: ended ? false : COMMENT_POLL_MS } }
  )
  const data = query.data
  // Gộp trang mới vào danh sách hiện có (polling theo after).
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
  const hide = useSellerLivestreamsHideComment({
    mutation: {
      onSuccess: (_, variables) =>
        setHidden((prev) => new Set(prev).add(variables.commentId)),
      onError: (error) => toast.error(mutationError(error, t("hideFailed"))),
    },
  })

  return (
    <SellerCard title={t("title")} className="flex flex-col xl:max-h-[720px]">
      {query.isError && comments.length === 0 && (
        <SellerQueryError error={query.error} onRetry={() => query.refetch()} />
      )}
      {comments.length === 0 && !query.isError && (
        <EmptyState>{query.isPending ? t("loading") : t("empty")}</EmptyState>
      )}
      {comments.length > 0 && (
        <ol
          ref={list}
          aria-live="polite"
          className="min-h-0 flex-1 space-y-2 overflow-y-auto"
        >
          {comments.map((comment) => {
            const isHidden = comment.hidden || hidden.has(comment.commentId)
            return (
              <li
                key={comment.commentId}
                className={cn(
                  "flex items-start gap-2 rounded-lg bg-[#fbf8f3] p-2 text-sm",
                  isHidden && "opacity-60"
                )}
              >
                <div className="min-w-0 flex-1">
                  <span className="font-semibold">{comment.authorName}</span>{" "}
                  <span className={cn(isHidden && "line-through")}>
                    {comment.content}
                  </span>
                  {isHidden && (
                    <span className="ml-1 text-xs text-[#6b6863]">
                      {t("hiddenLabel")}
                    </span>
                  )}
                </div>
                {!isHidden && (
                  <button
                    type="button"
                    className="grid size-7 shrink-0 place-items-center rounded-full text-[#6b6863] hover:bg-white hover:text-[#b42318]"
                    aria-label={t("hide", { name: comment.authorName })}
                    disabled={hide.isPending}
                    onClick={() =>
                      hide.mutate({
                        storeId,
                        streamId: live.streamId,
                        commentId: comment.commentId,
                      })
                    }
                  >
                    <HideIcon size={14} aria-hidden />
                  </button>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </SellerCard>
  )
}
