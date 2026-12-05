"use client"

import {
  getSellerShortVideosGetShortVideoQueryKey,
  getSellerShortVideosListQueryKey,
  getSellerMarketingAnalyticsGetMarketingQueryKey,
  useProductsList,
  useSellerShortVideosCreate,
  useSellerShortVideosGetShortVideo,
  useSellerShortVideosUpdate,
} from "@shared/api-client/shop"
import { MediaUpload } from "@shared/ui/components/media-upload"
import { cn } from "@shared/ui/lib/utils"
import { keepPreviousData, useQueryClient } from "@tanstack/react-query"
import { ChevronLeft, Loader2, Search, Trash2, X } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState, type ReactNode } from "react"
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
  SellerCard,
  SellerNotice,
  SellerPageHeader,
  sellerButton,
  sellerField,
} from "../seller/seller-ui"
import { useSellerUpload } from "../seller/use-seller-upload"
import {
  MAX_VIDEO_PRODUCTS,
  buildVideoInput,
  emptyVideoForm,
  isPreviewableUrl,
  videoFormFrom,
  type FormErrorCode,
  type ShortVideo,
  type VideoField,
  type VideoFormState,
} from "./growth-helpers"
import {
  CardLoading,
  ConfirmDialog,
  EmptyState,
  FieldMessage,
  StoreGate,
} from "./growth-ui"
import { useRemoveVideo } from "./video-list"

export function SellerVideoCreate() {
  const t = useTranslations("sellerGrowth.videoForm")
  return (
    <StoreGate title={t("createTitle")}>
      {(store) => <VideoForm storeId={store.storeId} storeCode={store.code} />}
    </StoreGate>
  )
}

export function SellerVideoEdit({ videoId }: { videoId: string }) {
  const t = useTranslations("sellerGrowth.videoForm")
  return (
    <StoreGate title={t("editTitle")}>
      {(store) => (
        <VideoEditLoader
          storeId={store.storeId}
          storeCode={store.code}
          videoId={videoId}
        />
      )}
    </StoreGate>
  )
}

function VideoEditLoader({
  storeId,
  storeCode,
  videoId,
}: {
  storeId: string
  storeCode: string | null
  videoId: string
}) {
  const query = useSellerShortVideosGetShortVideo(storeId, videoId)
  if (query.isPending) return <CardLoading rows={3} />
  if (query.isError)
    return (
      <SellerQueryError error={query.error} onRetry={() => query.refetch()} />
    )
  return (
    <VideoForm storeId={storeId} storeCode={storeCode} video={query.data} />
  )
}

export type ProductLabel = { name: string; imageUrl: string | null }

function Field({
  id,
  label,
  hint,
  error,
  serverError,
  children,
}: {
  id: string
  label: ReactNode
  hint?: ReactNode
  error?: FormErrorCode
  serverError?: string
  children: ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className={sellerField.label}>
        {label}
      </label>
      {children}
      {hint && <p className={sellerField.hint}>{hint}</p>}
      <FieldMessage id={`${id}-error`} code={error} message={serverError} />
    </div>
  )
}

/** Đăng/sửa video ngắn: tải video, ảnh bìa tùy chọn (xem trước), tối đa 6 sản phẩm của cửa hàng. */
function VideoForm({
  storeId,
  storeCode,
  video,
}: {
  storeId: string
  storeCode: string | null
  video?: ShortVideo
}) {
  const t = useTranslations("sellerGrowth.videoForm")
  const router = useRouter()
  const queryClient = useQueryClient()
  const mutationError = useSellerMutationErrorMessage()
  const [form, setForm] = useState<VideoFormState>(() =>
    video ? videoFormFrom(video) : emptyVideoForm()
  )
  const [labels, setLabels] = useState<Record<string, ProductLabel>>(() =>
    Object.fromEntries(
      (video?.products ?? []).map((product) => [
        product.productId,
        { name: product.name, imageUrl: product.imageUrl },
      ])
    )
  )
  const [errors, setErrors] = useState<
    Partial<Record<VideoField, FormErrorCode>>
  >({})
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string>()
  const [confirmDelete, setConfirmDelete] = useState(false)
  // Sửa video: tệp vào thẳng thư mục video; đăng mới thì API chuyển khi lưu.
  const upload = useSellerUpload({ storeCode, videoId: video?.videoId })

  const onSaved = async (saved: ShortVideo) => {
    queryClient.setQueryData(
      getSellerShortVideosGetShortVideoQueryKey(storeId, saved.videoId),
      saved
    )
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: getSellerShortVideosListQueryKey(storeId),
      }),
      queryClient.invalidateQueries({
        queryKey: getSellerMarketingAnalyticsGetMarketingQueryKey(storeId),
      }),
    ])
    toast.success(video ? t("updated") : t("created"))
    router.push(sellerHref("/videos"))
  }
  const onError = (error: unknown) => {
    const info = getSellerErrorInfo(error)
    // Video ngoài hệ thống (không phải Cloudinary) vẫn cần ảnh bìa.
    if (info.code === "COVER_IMAGE_REQUIRED") {
      setServerErrors({ coverImageUrl: t("coverRequired") })
      return
    }
    setServerErrors(info.fieldErrors)
    if (Object.keys(info.fieldErrors).length === 0)
      setFormError(mutationError(error, t("failed")))
  }
  const create = useSellerShortVideosCreate({
    mutation: { onSuccess: onSaved, onError },
  })
  const update = useSellerShortVideosUpdate({
    mutation: { onSuccess: onSaved, onError },
  })
  const remove = useRemoveVideo(storeId, () => {
    setConfirmDelete(false)
    router.push(sellerHref("/videos"))
  })
  const saving = create.isPending || update.isPending

  const set = <K extends keyof VideoFormState>(
    key: K,
    value: VideoFormState[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }))
    setErrors((prev) => ({ ...prev, [key]: undefined }))
    setServerErrors((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
  }
  const fieldProps = (key: VideoField) => ({
    id: `video-${key}`,
    "aria-invalid": Boolean(errors[key] || serverErrors[key]) || undefined,
    "aria-describedby": `video-${key}-error`,
  })
  const mediaProps = (key: "videoUrl" | "coverImageUrl") => ({
    ...upload,
    ...fieldProps(key),
    "aria-invalid": Boolean(errors[key] || serverErrors[key]),
    hideLabel: true,
    disabled: saving,
    value: form[key].trim() || null,
    onChange: (next: string | null) => set(key, next ?? ""),
  })
  const toggleProduct = (productId: string, label: ProductLabel) => {
    setLabels((prev) => ({ ...prev, [productId]: label }))
    set(
      "productIds",
      toggleLimited(form.productIds, productId, MAX_VIDEO_PRODUCTS)
    )
  }
  const cover = form.coverImageUrl.trim()
  const videoUrl = form.videoUrl.trim()

  return (
    <section className="space-y-6">
      <Link
        href={sellerHref("/videos")}
        className="inline-flex items-center gap-1 text-sm font-semibold text-[#247456] hover:underline"
      >
        <ChevronLeft size={16} aria-hidden />
        {t("back")}
      </Link>
      <SellerPageHeader
        title={video ? t("editTitle") : t("createTitle")}
        description={t("description")}
        actions={
          video && (
            <button
              type="button"
              className={sellerButton.danger}
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 size={16} aria-hidden />
              {t("delete")}
            </button>
          )
        }
      />

      <form
        method="post"
        noValidate
        className="space-y-6"
        onSubmit={(event) => {
          event.preventDefault()
          setFormError(undefined)
          const result = buildVideoInput(form)
          setErrors(result.errors)
          if (!result.data) return
          if (video)
            update.mutate({
              storeId,
              videoId: video.videoId,
              data: result.data,
            })
          else create.mutate({ storeId, data: result.data })
        }}
      >
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
          <SellerCard title={t("content")}>
            <div className="space-y-4">
              <Field
                id="video-title"
                label={t("titleLabel")}
                error={errors.title}
                serverError={serverErrors.title}
              >
                <input
                  {...fieldProps("title")}
                  value={form.title}
                  maxLength={150}
                  onChange={(event) => set("title", event.target.value)}
                  className={sellerField.input}
                />
              </Field>
              <Field
                id="video-caption"
                label={t("caption")}
                error={errors.caption}
                serverError={serverErrors.caption}
              >
                <textarea
                  {...fieldProps("caption")}
                  value={form.caption}
                  maxLength={2000}
                  onChange={(event) => set("caption", event.target.value)}
                  className={sellerField.textarea}
                />
              </Field>
              <Field
                id="video-videoUrl"
                label={t("videoUrl")}
                error={errors.videoUrl}
                serverError={serverErrors.videoUrl}
              >
                <MediaUpload
                  {...mediaProps("videoUrl")}
                  kind="video"
                  label={t("videoUrl")}
                  hint={t("videoHint")}
                  purpose="video"
                />
              </Field>
              <Field
                id="video-coverImageUrl"
                label={t("coverUrl")}
                error={errors.coverImageUrl}
                serverError={serverErrors.coverImageUrl}
              >
                <MediaUpload
                  {...mediaProps("coverImageUrl")}
                  label={t("coverUrl")}
                  hint={t("coverHint")}
                  purpose="video-cover"
                />
              </Field>
            </div>
          </SellerCard>

          <SellerCard title={t("preview")}>
            <div className="space-y-3">
              <div className="grid aspect-[9/12] place-items-center overflow-hidden rounded-lg bg-[#e9e1d6] text-sm text-[#6b6863]">
                {isPreviewableUrl(videoUrl) ? (
                  <video
                    src={videoUrl}
                    poster={isPreviewableUrl(cover) ? cover : undefined}
                    controls
                    preload="metadata"
                    aria-label={t("coverAlt")}
                    className="size-full bg-black object-contain"
                  />
                ) : isPreviewableUrl(cover) ? (
                  // eslint-disable-next-line @next/next/no-img-element -- ảnh bìa từ URL người bán nhập.
                  <img
                    src={cover}
                    alt={t("coverAlt")}
                    className="size-full object-cover"
                  />
                ) : (
                  t("noCover")
                )}
              </div>
            </div>
          </SellerCard>
        </div>

        <ProductPicker
          storeId={storeId}
          selected={form.productIds}
          labels={labels}
          error={errors.productIds}
          serverError={serverErrors.productIds}
          onToggle={toggleProduct}
        />

        {formError && (
          <SellerNotice tone="red" role="alert">
            {formError}
          </SellerNotice>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <Link href={sellerHref("/videos")} className={sellerButton.outline}>
            {t("cancel")}
          </Link>
          <button
            type="submit"
            className={sellerButton.primary}
            disabled={saving}
          >
            {saving && (
              <Loader2 size={16} className="animate-spin" aria-hidden />
            )}
            {video ? t("save") : t("publish")}
          </button>
        </div>
      </form>

      {video && (
        <ConfirmDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title={t("confirmDeleteTitle")}
          description={t("confirmDeleteBody", { title: video.title })}
          confirmLabel={t("delete")}
          pending={remove.isPending}
          onConfirm={() => remove.mutate({ storeId, videoId: video.videoId })}
        />
      )}
    </section>
  )
}

/**
 * Chọn sản phẩm của cửa hàng (mặc định tối đa 6 cho video ngắn); sản phẩm bị khóa
 * không gắn được. Livestream truyền giới hạn riêng và chặn thêm sản phẩm đang ẩn.
 */
export function ProductPicker({
  storeId,
  selected,
  labels,
  error,
  serverError,
  onToggle,
  max = MAX_VIDEO_PRODUCTS,
  idPrefix = "video",
  blockedLabel,
}: {
  storeId: string
  selected: string[]
  labels: Record<string, ProductLabel>
  error?: FormErrorCode
  serverError?: string
  onToggle: (productId: string, label: ProductLabel) => void
  max?: number
  idPrefix?: string
  /** Nhãn lý do không chọn được theo trạng thái; null là chọn được. */
  blockedLabel?: (status: string) => string | null
}) {
  const t = useTranslations("sellerGrowth.videoForm")
  const [searchDraft, setSearchDraft] = useState("")
  const [search, setSearch] = useState("")
  const query = useProductsList(
    storeId,
    { limit: 20, ...(search ? { search } : {}) },
    { query: { placeholderData: keepPreviousData } }
  )
  const items = query.data?.items
  const full = selected.length >= max
  const blocked = (status: string) =>
    blockedLabel ? blockedLabel(status) : status === "Khoa" ? t("locked") : null

  return (
    <SellerCard
      title={t("products")}
      description={t("productsHint", {
        count: selected.length,
        max,
      })}
    >
      {selected.length > 0 && (
        <ul className="mb-4 flex flex-wrap gap-2" aria-label={t("selected")}>
          {selected.map((id) => (
            <li
              key={id}
              className="inline-flex items-center gap-1 rounded-full bg-[#e8f3ee] py-1 pr-1 pl-3 text-sm text-[#247456]"
            >
              {labels[id]?.name ?? id}
              <button
                type="button"
                aria-label={t("removeProduct", {
                  name: labels[id]?.name ?? id,
                })}
                onClick={() =>
                  onToggle(id, labels[id] ?? { name: id, imageUrl: null })
                }
                className="grid size-6 place-items-center rounded-full hover:bg-white"
              >
                <X size={14} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <FieldMessage
        id={`${idPrefix}-productIds-error`}
        code={error}
        message={serverError}
      />
      <div className="relative mb-3 sm:w-72">
        <Search
          size={16}
          aria-hidden
          className="absolute top-1/2 left-3 -translate-y-1/2 text-[#9a948c]"
        />
        <input
          type="search"
          value={searchDraft}
          maxLength={200}
          onChange={(event) => setSearchDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault()
              setSearch(searchDraft.trim())
            }
          }}
          placeholder={t("searchProducts")}
          aria-label={t("searchProducts")}
          className={cn(sellerField.input, "h-10 pl-9")}
        />
      </div>
      {query.isPending && <CardLoading />}
      {query.isError && (
        <SellerQueryError error={query.error} onRetry={() => query.refetch()} />
      )}
      {items && items.length === 0 && (
        <EmptyState>{t("noProducts")}</EmptyState>
      )}
      {items && items.length > 0 && (
        <ul className="grid max-h-80 gap-2 overflow-y-auto sm:grid-cols-2">
          {items.map((product) => {
            const checked = selected.includes(product.productId)
            const reason = blocked(product.status)
            const disabled = (reason !== null && !checked) || (!checked && full)
            return (
              <li key={product.productId}>
                <label
                  className={cn(
                    "flex items-center gap-3 rounded-lg border bg-[#fbf8f3] px-3 py-2 text-sm",
                    checked ? "border-[#65be9c]" : "border-transparent",
                    disabled
                      ? "cursor-not-allowed opacity-60"
                      : "cursor-pointer"
                  )}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    onChange={() =>
                      onToggle(product.productId, {
                        name: product.name,
                        imageUrl: null,
                      })
                    }
                    className="accent-[#247456]"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {product.name}
                    </span>
                    {reason && (
                      <span className="text-xs text-[#b42318]">{reason}</span>
                    )}
                  </span>
                </label>
              </li>
            )
          })}
        </ul>
      )}
    </SellerCard>
  )
}
