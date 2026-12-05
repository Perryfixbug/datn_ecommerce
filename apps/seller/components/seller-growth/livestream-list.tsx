"use client"

import {
  getSellerLivestreamsListQueryKey,
  useSellerLivestreamsCreate,
  useSellerLivestreamsList,
} from "@shared/api-client/shop"
import { MediaUpload } from "@shared/ui/components/media-upload"
import { cn } from "@shared/ui/lib/utils"
import { keepPreviousData, useQueryClient } from "@tanstack/react-query"
import {
  Camera,
  ChevronLeft,
  Loader2,
  MessageSquare,
  MonitorPlay,
  Plus,
  Radio,
  Users,
} from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"

import { Link, useRouter } from "@/i18n/navigation"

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
import { useSellerUpload } from "../seller/use-seller-upload"
import {
  currentCursor,
  popCursor,
  pushCursor,
  type FormErrorCode,
} from "./growth-helpers"
import {
  CardLoading,
  CursorPager,
  EmptyState,
  FieldMessage,
  StoreGate,
} from "./growth-ui"
import {
  LIVE_SOURCES,
  MAX_LIVE_PRODUCTS,
  buildLiveInput,
  emptyLiveForm,
  liveDuration,
  liveStatusTone,
  type LiveField,
  type LiveFormState,
  type Livestream,
} from "./livestream-helpers"
import { ProductPicker, type ProductLabel } from "./video-form"

const PAGE_SIZE = 10

export function SellerLivestreamList() {
  const t = useTranslations("sellerGrowth.livestreams")
  return (
    <StoreGate title={t("title")}>
      {(store) => <LivestreamListContent storeId={store.storeId} />}
    </StoreGate>
  )
}

function LivestreamListContent({ storeId }: { storeId: string }) {
  const t = useTranslations("sellerGrowth.livestreams")
  const format = useFormatter()
  const [stack, setStack] = useState<string[]>([])
  const cursor = currentCursor(stack)
  const query = useSellerLivestreamsList(
    storeId,
    { limit: PAGE_SIZE, ...(cursor ? { cursor } : {}) },
    { query: { placeholderData: keepPreviousData } }
  )
  const items = query.data?.items
  // Phiên mới nhất luôn ở trang đầu: còn mở thì không tạo phiên khác.
  const open =
    stack.length === 0
      ? items?.find((item) => item.status !== "DaKetThuc")
      : undefined

  return (
    <section className="space-y-6">
      <SellerPageHeader
        storeFilter
        title={t("title")}
        description={t("description")}
        actions={
          open ? (
            <Link
              href={sellerHref(`/livestreams/${open.streamId}`)}
              className={sellerButton.primary}
            >
              <Radio size={16} aria-hidden />
              {t("openRoom")}
            </Link>
          ) : (
            <Link
              href={sellerHref("/livestreams/new")}
              className={sellerButton.primary}
            >
              <Plus size={16} aria-hidden />
              {t("create")}
            </Link>
          )
        }
      />
      {open && (
        <SellerNotice tone="amber">
          {t("openNotice", { title: open.title })}
        </SellerNotice>
      )}
      <SellerCard title={t("history")}>
        {query.isPending && <CardLoading rows={2} />}
        {query.isError && (
          <SellerQueryError
            error={query.error}
            onRetry={() => query.refetch()}
          />
        )}
        {items && items.length === 0 && <EmptyState>{t("empty")}</EmptyState>}
        {items && items.length > 0 && (
          <ul className="space-y-3">
            {items.map((live) => (
              <LivestreamRow key={live.streamId} live={live} format={format} />
            ))}
          </ul>
        )}
        <CursorPager
          hasPrevious={stack.length > 0}
          nextCursor={query.data?.nextCursor}
          busy={query.isFetching}
          onPrevious={() => setStack(popCursor)}
          onNext={(next) => setStack((prev) => pushCursor(prev, next))}
        />
      </SellerCard>
    </section>
  )
}

function LivestreamRow({
  live,
  format,
}: {
  live: Livestream
  format: ReturnType<typeof useFormatter>
}) {
  const t = useTranslations("sellerGrowth.livestreams")
  const duration = liveDuration(live.startedAt, live.endedAt)
  return (
    <li className="flex flex-col gap-4 rounded-lg bg-[#fbf8f3] p-3 sm:flex-row sm:items-center">
      <div className="aspect-video w-full shrink-0 overflow-hidden rounded-md bg-[#e9e1d6] sm:w-40">
        {/* eslint-disable-next-line @next/next/no-img-element -- ảnh bìa từ URL người bán tải lên. */}
        <img
          src={live.coverImageUrl}
          alt=""
          loading="lazy"
          className="size-full object-cover"
        />
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="truncate font-semibold">{live.title}</h3>
          <SellerBadge tone={liveStatusTone(live.status)}>
            {t(`status.${live.status}`)}
          </SellerBadge>
          <span className="text-xs text-[#6b6863]">
            {t(`source.${live.source}`)}
          </span>
        </div>
        <p className="text-xs text-[#6b6863]">
          {live.startedAt
            ? t("startedAt", {
                date: format.dateTime(new Date(live.startedAt), {
                  dateStyle: "medium",
                  timeStyle: "short",
                }),
              })
            : t("createdAt", {
                date: format.dateTime(new Date(live.createdAt), {
                  dateStyle: "medium",
                  timeStyle: "short",
                }),
              })}
          {duration && ` · ${t("duration", { value: duration })}`}
        </p>
        <p className="flex flex-wrap gap-4 text-xs text-[#6b6863]">
          <span className="inline-flex items-center gap-1">
            <Users size={12} aria-hidden />
            {t("peakViewers", { count: live.peakViewerCount })}
          </span>
          <span className="inline-flex items-center gap-1">
            <MessageSquare size={12} aria-hidden />
            {t("comments", { count: live.commentCount })}
          </span>
        </p>
      </div>
      {live.status !== "DaKetThuc" && (
        <Link
          href={sellerHref(`/livestreams/${live.streamId}`)}
          className={sellerButton.small}
        >
          <Radio size={14} aria-hidden />
          {t("openRoom")}
        </Link>
      )}
    </li>
  )
}

export function SellerLivestreamCreate() {
  const t = useTranslations("sellerGrowth.livestreamForm")
  return (
    <StoreGate title={t("title")}>
      {(store) => (
        <LivestreamForm storeId={store.storeId} storeCode={store.code} />
      )}
    </StoreGate>
  )
}

/** S-055 tạo phiên: tiêu đề, ảnh bìa, nguồn phát (OBS/camera) và sản phẩm giới thiệu. */
function LivestreamForm({
  storeId,
  storeCode,
}: {
  storeId: string
  storeCode: string | null
}) {
  const t = useTranslations("sellerGrowth.livestreamForm")
  const router = useRouter()
  const queryClient = useQueryClient()
  const mutationError = useSellerMutationErrorMessage()
  const [form, setForm] = useState<LiveFormState>(emptyLiveForm)
  const [labels, setLabels] = useState<Record<string, ProductLabel>>({})
  const [errors, setErrors] = useState<
    Partial<Record<LiveField, FormErrorCode>>
  >({})
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string>()
  // Phiên chưa có id: ảnh bìa vào thư mục tạm, API chuyển khi lưu.
  const upload = useSellerUpload({ storeCode })
  const create = useSellerLivestreamsCreate({
    mutation: {
      onSuccess: async (live) => {
        await queryClient.invalidateQueries({
          queryKey: getSellerLivestreamsListQueryKey(storeId),
        })
        toast.success(t("created"))
        router.push(sellerHref(`/livestreams/${live.streamId}`))
      },
      onError: (error) => {
        const info = getSellerErrorInfo(error)
        setServerErrors(info.fieldErrors)
        if (Object.keys(info.fieldErrors).length === 0)
          setFormError(mutationError(error, t("failed")))
      },
    },
  })

  const set = <K extends keyof LiveFormState>(
    key: K,
    value: LiveFormState[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }))
    setErrors((prev) => ({ ...prev, [key]: undefined }))
    setServerErrors((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  return (
    <section className="space-y-6">
      <Link
        href={sellerHref("/livestreams")}
        className="inline-flex items-center gap-1 text-sm font-semibold text-[#247456] hover:underline"
      >
        <ChevronLeft size={16} aria-hidden />
        {t("back")}
      </Link>
      <SellerPageHeader title={t("title")} description={t("description")} />
      <form
        method="post"
        noValidate
        className="space-y-6"
        onSubmit={(event) => {
          event.preventDefault()
          setFormError(undefined)
          const result = buildLiveInput(form)
          setErrors(result.errors)
          if (result.data) create.mutate({ storeId, data: result.data })
        }}
      >
        <SellerCard title={t("content")}>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="live-title" className={sellerField.label}>
                {t("titleLabel")}
              </label>
              <input
                id="live-title"
                value={form.title}
                maxLength={150}
                aria-invalid={
                  Boolean(errors.title || serverErrors.title) || undefined
                }
                aria-describedby="live-title-error"
                onChange={(event) => set("title", event.target.value)}
                className={sellerField.input}
              />
              <FieldMessage
                id="live-title-error"
                code={errors.title}
                message={serverErrors.title}
              />
            </div>
            <div className="space-y-1.5">
              <span className={sellerField.label}>{t("cover")}</span>
              <MediaUpload
                {...upload}
                id="live-coverImageUrl"
                aria-invalid={Boolean(
                  errors.coverImageUrl || serverErrors.coverImageUrl
                )}
                aria-describedby="live-coverImageUrl-error"
                hideLabel
                label={t("cover")}
                hint={t("coverHint")}
                purpose="video-cover"
                disabled={create.isPending}
                value={form.coverImageUrl.trim() || null}
                onChange={(next) => set("coverImageUrl", next ?? "")}
              />
              <FieldMessage
                id="live-coverImageUrl-error"
                code={errors.coverImageUrl}
                message={serverErrors.coverImageUrl}
              />
            </div>
            <fieldset className="space-y-2">
              <legend className={sellerField.label}>{t("source")}</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {LIVE_SOURCES.map((source) => {
                  const Icon = source === "OBS" ? MonitorPlay : Camera
                  const checked = form.source === source
                  return (
                    <label
                      key={source}
                      className={cn(
                        "flex cursor-pointer gap-3 rounded-lg border bg-[#fbf8f3] p-3 text-sm",
                        checked ? "border-[#65be9c]" : "border-transparent"
                      )}
                    >
                      <input
                        type="radio"
                        name="live-source"
                        value={source}
                        checked={checked}
                        onChange={() => set("source", source)}
                        className="mt-1 accent-[#247456]"
                      />
                      <span>
                        <span className="flex items-center gap-1.5 font-semibold">
                          <Icon size={16} aria-hidden />
                          {t(`sources.${source}.label`)}
                        </span>
                        <span className="mt-0.5 block text-xs text-[#6b6863]">
                          {t(`sources.${source}.hint`)}
                        </span>
                      </span>
                    </label>
                  )
                })}
              </div>
              <p className={sellerField.hint}>{t("qualityNote")}</p>
            </fieldset>
          </div>
        </SellerCard>

        <ProductPicker
          storeId={storeId}
          idPrefix="live"
          max={MAX_LIVE_PRODUCTS}
          selected={form.productIds}
          labels={labels}
          error={
            errors.productIds === "tooMany" ? undefined : errors.productIds
          }
          serverError={
            errors.productIds === "tooMany"
              ? t("tooManyProducts", { max: MAX_LIVE_PRODUCTS })
              : serverErrors.productIds
          }
          blockedLabel={(status) =>
            status === "Hien"
              ? null
              : t(`productBlocked.${status === "Khoa" ? "Khoa" : "An"}`)
          }
          onToggle={(productId, label) => {
            setLabels((prev) => ({ ...prev, [productId]: label }))
            set(
              "productIds",
              toggleLimited(form.productIds, productId, MAX_LIVE_PRODUCTS)
            )
          }}
        />

        {formError && (
          <SellerNotice tone="red" role="alert">
            {formError}
          </SellerNotice>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <Link
            href={sellerHref("/livestreams")}
            className={sellerButton.outline}
          >
            {t("cancel")}
          </Link>
          <button
            type="submit"
            className={sellerButton.primary}
            disabled={create.isPending}
          >
            {create.isPending && (
              <Loader2 size={16} className="animate-spin" aria-hidden />
            )}
            {t("submit")}
          </button>
        </div>
      </form>
    </section>
  )
}
