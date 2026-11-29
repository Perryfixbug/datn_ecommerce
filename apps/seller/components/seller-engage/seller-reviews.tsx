"use client"

import {
  getSellerStoreReviewsListSellerReviewsQueryKey,
  useSellerStoreReviewsListSellerReviews,
  useSellerStoreReviewsReplyToReview,
  type SellerStoreReviewsListSellerReviewsQueryResult,
} from "@shared/api-client/shop"
import * as shop from "@shared/api-contract/shop"
import { keepPreviousData, useQueryClient } from "@tanstack/react-query"
import { useLocale, useTranslations } from "next-intl"
import { useId, useState } from "react"
import { toast } from "sonner"

import {
  formatAverage,
  ratingRows,
  safeImageUrl,
  validText,
} from "@/components/seller-engage/engage-helpers"
import { getSellerErrorInfo } from "@/components/seller/seller-helpers"
import {
  SellerQueryError,
  useSellerMutationErrorMessage,
} from "@/components/seller/seller-query-state"
import {
  SellerBadge,
  SellerCard,
  SellerMetric,
  SellerNotice,
  SellerPageHeader,
  sellerButton,
  sellerField,
} from "@/components/seller/seller-ui"
import { useRouter } from "@/i18n/navigation"

import {
  patchReviewFilters,
  reviewFilterQuery,
  reviewListParams,
  reviewProductOptions,
  type ReviewFilters,
  type SellerReview,
} from "./seller-engage-helpers"
import {
  EngageLoading,
  EngagePager,
  FilterPills,
  StarRow,
  formatDateTime,
  useCursorStack,
} from "./seller-engage-ui"

const PAGE_SIZE = 10
const REPLY_MAX = shop.sellerStoreReviewsReplyToReviewBodyContentMax

type Summary = SellerStoreReviewsListSellerReviewsQueryResult["summary"]

/** S-032/S-033: đánh giá sản phẩm và cửa hàng của gian hàng, phản hồi một lần. */
export function SellerReviews({
  storeId,
  filters,
}: {
  storeId: string
  filters: ReviewFilters
}) {
  const t = useTranslations("sellerEngage.reviews")
  const router = useRouter()
  const pager = useCursorStack()
  const query = useSellerStoreReviewsListSellerReviews(
    storeId,
    reviewListParams(filters, PAGE_SIZE, pager.cursor),
    { query: { retry: false, placeholderData: keepPreviousData } }
  )
  const data = query.data
  const items = data?.items ?? []
  const filtered = Object.keys(filters).length > 0

  const apply = (patch: Partial<ReviewFilters>) =>
    router.push({
      pathname: "/reviews",
      query: reviewFilterQuery(storeId, patchReviewFilters(filters, patch)),
    })

  const selectedName = items.find(
    (item) => item.productId === filters.productId
  )?.productName
  const products = reviewProductOptions(
    items,
    filters.productId
      ? { productId: filters.productId, productName: selectedName }
      : undefined
  )

  return (
    <section className="space-y-6">
      <SellerPageHeader title={t("title")} description={t("description")} />
      {query.isPending ? (
        <EngageLoading />
      ) : query.isError && !data ? (
        <SellerQueryError
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : data ? (
        <>
          <ReviewSummary
            summary={data.summary}
            unrepliedCount={data.unrepliedCount}
          />
          <SellerCard>
            <div
              role="search"
              aria-label={t("filters")}
              className="flex flex-wrap items-end gap-4"
            >
              <FilterPills
                label={t("kind")}
                value={filters.kind ?? "all"}
                options={(["all", "product", "store"] as const).map(
                  (value) => ({ value, label: t(`kinds.${value}`) })
                )}
                onChange={(value) =>
                  apply({ kind: value === "all" ? undefined : value })
                }
              />
              <SelectField
                label={t("rating")}
                value={filters.rating ? String(filters.rating) : ""}
                onChange={(value) =>
                  apply({ rating: value ? Number(value) : undefined })
                }
                options={[
                  { value: "", label: t("repliedOptions.all") },
                  ...[5, 4, 3, 2, 1].map((stars) => ({
                    value: String(stars),
                    label: t("ratingOption", { stars }),
                  })),
                ]}
              />
              <SelectField
                label={t("replied")}
                value={
                  filters.replied === undefined ? "" : String(filters.replied)
                }
                onChange={(value) =>
                  apply({ replied: value ? value === "true" : undefined })
                }
                options={[
                  { value: "", label: t("repliedOptions.all") },
                  { value: "false", label: t("repliedOptions.false") },
                  { value: "true", label: t("repliedOptions.true") },
                ]}
              />
              {filters.kind !== "store" && (
                <SelectField
                  label={t("product")}
                  value={filters.productId ?? ""}
                  onChange={(value) => apply({ productId: value || undefined })}
                  options={[
                    { value: "", label: t("allProducts") },
                    ...products.map((item) => ({
                      value: item.productId,
                      label: item.name,
                    })),
                  ]}
                />
              )}
              {filtered && (
                <button
                  type="button"
                  className={sellerButton.small}
                  onClick={() =>
                    router.push({
                      pathname: "/reviews",
                      query: { store: storeId },
                    })
                  }
                >
                  {t("clearFilters")}
                </button>
              )}
            </div>
          </SellerCard>
          {query.isError && (
            <SellerQueryError
              error={query.error}
              onRetry={() => void query.refetch()}
            />
          )}
          {items.length ? (
            <ul className="space-y-4" aria-busy={query.isFetching}>
              {items.map((review) => (
                <ReviewItem
                  key={review.reviewId}
                  review={review}
                  storeId={storeId}
                  onFilterProduct={(productId) =>
                    apply({ productId, kind: "product" })
                  }
                />
              ))}
            </ul>
          ) : (
            <SellerNotice>
              {filtered ? t("emptyFiltered") : t("empty")}
            </SellerNotice>
          )}
          <EngagePager
            summary={t("count", { count: data.total })}
            pager={pager}
            nextCursor={data.nextCursor}
            disabled={query.isFetching}
          />
        </>
      ) : null}
    </section>
  )
}

function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: { value: string; label: string }[]
  onChange: (value: string) => void
}) {
  const id = useId()
  return (
    <div className="min-w-40 space-y-1.5">
      <label htmlFor={id} className={sellerField.label}>
        {label}
      </label>
      <select
        id={id}
        value={value}
        className={`${sellerField.input} h-9`}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  )
}

function ReviewSummary({
  summary,
  unrepliedCount,
}: {
  summary: Summary
  unrepliedCount: number
}) {
  const t = useTranslations("sellerEngage.reviews")
  const locale = useLocale()
  const average = formatAverage(summary.average, locale)
  return (
    <SellerCard title={t("summaryTitle")}>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <dl className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
          <SellerMetric
            label={t("average")}
            value={
              average ? (
                <span className="flex items-center gap-2">
                  {average}
                  <StarRow
                    rating={Math.round(summary.average ?? 0)}
                    label={t("ratingLabel", { rating: average })}
                  />
                </span>
              ) : undefined
            }
          />
          <SellerMetric label={t("total")} value={summary.total} />
          <SellerMetric label={t("unreplied")} value={unrepliedCount} />
        </dl>
        <ul className="space-y-2">
          {ratingRows(summary.breakdown).map((row) => (
            <li
              key={row.stars}
              className="grid grid-cols-[56px_1fr_40px] items-center gap-3 text-sm"
              aria-label={t("starCount", {
                stars: row.stars,
                count: row.count,
              })}
            >
              <span className="text-[#6b6863]">
                {t("starRow", { stars: row.stars })}
              </span>
              <span className="h-2 overflow-hidden rounded-full bg-[#ece6dd]">
                <span
                  className="block h-full rounded-full bg-[#247456]"
                  style={{ width: `${row.percent}%` }}
                />
              </span>
              <span className="text-right text-[#252821]">{row.count}</span>
            </li>
          ))}
        </ul>
      </div>
    </SellerCard>
  )
}

function ReviewItem({
  review,
  storeId,
  onFilterProduct,
}: {
  review: SellerReview
  storeId: string
  onFilterProduct: (productId: string) => void
}) {
  const t = useTranslations("sellerEngage.reviews")
  const locale = useLocale()
  const images = review.imageUrls
    .map((url) => safeImageUrl(url))
    .filter((url): url is string => Boolean(url))

  return (
    <SellerCard as="li" className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          {review.kind === "product" ? (
            <>
              {review.productId ? (
                <button
                  type="button"
                  className="text-left font-semibold text-[#252821] hover:text-[#247456] hover:underline"
                  aria-label={t("filterByProduct", {
                    name: review.productName ?? review.productId,
                  })}
                  onClick={() => onFilterProduct(review.productId as string)}
                >
                  {review.productName ?? `#${review.productId}`}
                </button>
              ) : (
                <strong className="font-semibold">{review.productName}</strong>
              )}
              {review.variantName && (
                <p className="text-sm text-[#6b6863]">
                  {t("variant", { name: review.variantName })}
                </p>
              )}
            </>
          ) : (
            <SellerBadge tone="neutral">{t("storeReview")}</SellerBadge>
          )}
          <p className="text-xs text-[#6b6863]">
            {t("by", {
              name: review.buyerName,
              date: formatDateTime(review.createdAt, locale),
            })}
            {" · "}
            {t("order", { code: review.orderCode ?? `#${review.orderId}` })}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StarRow
            rating={review.rating}
            label={t("ratingLabel", { rating: review.rating })}
          />
          <SellerBadge tone={review.reply ? "green" : "amber"}>
            {review.reply
              ? t("repliedOptions.true")
              : t("repliedOptions.false")}
          </SellerBadge>
        </div>
      </div>
      <p className="text-sm whitespace-pre-wrap text-[#252821]">
        {review.content}
      </p>
      {images.length > 0 && (
        <ul aria-label={t("images")} className="flex flex-wrap gap-2">
          {images.map((url, index) => (
            <li key={url}>
              <a href={url} target="_blank" rel="noreferrer noopener">
                {/* eslint-disable-next-line @next/next/no-img-element -- URL ảnh tùy ý của người mua, chưa khai báo remotePatterns */}
                <img
                  src={url}
                  alt={t("imageAlt", { index: index + 1 })}
                  className="size-16 rounded-md object-cover"
                />
              </a>
            </li>
          ))}
        </ul>
      )}
      {review.reply ? (
        <div className="rounded-lg bg-[#fbf8f3] p-4">
          <p className="text-sm font-semibold text-[#247456]">
            {t("replyTitle")}
          </p>
          <p className="mt-1 text-sm whitespace-pre-wrap">
            {review.reply.content}
          </p>
          <p className="mt-1 text-xs text-[#6b6863]">
            {t("repliedAt", {
              date: formatDateTime(review.reply.repliedAt, locale),
            })}
          </p>
        </div>
      ) : (
        <ReplyForm storeId={storeId} reviewId={review.reviewId} />
      )}
    </SellerCard>
  )
}

function ReplyForm({
  storeId,
  reviewId,
}: {
  storeId: string
  reviewId: string
}) {
  const t = useTranslations("sellerEngage.reviews")
  const errorText = useSellerMutationErrorMessage()
  const client = useQueryClient()
  const id = useId()
  const [open, setOpen] = useState(false)
  const [content, setContent] = useState("")
  const [error, setError] = useState<string>()
  const refresh = () =>
    client.invalidateQueries({
      queryKey: getSellerStoreReviewsListSellerReviewsQueryKey(storeId),
    })
  const reply = useSellerStoreReviewsReplyToReview({
    mutation: {
      onSuccess: async () => {
        toast.success(t("replySuccess"))
        await refresh()
      },
      onError: (failure) => {
        // 409: đã có phản hồi (có thể từ phiên khác) → tải lại để hiển thị.
        if (getSellerErrorInfo(failure).status === 409) {
          setError(t("replyConflict"))
          void refresh()
          return
        }
        setError(errorText(failure, t("replyFailed")))
      },
    },
  })

  if (!open)
    return (
      <button
        type="button"
        className={sellerButton.small}
        onClick={() => setOpen(true)}
      >
        {t("replyOpen")}
      </button>
    )

  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault()
        if (!validText(content, REPLY_MAX)) {
          setError(t("replyRequired"))
          return
        }
        setError(undefined)
        reply.mutate({ storeId, reviewId, data: { content: content.trim() } })
      }}
    >
      <label htmlFor={id} className={sellerField.label}>
        {t("replyLabel")}
      </label>
      <textarea
        id={id}
        value={content}
        maxLength={REPLY_MAX}
        placeholder={t("replyPlaceholder")}
        aria-invalid={Boolean(error)}
        aria-describedby={`${id}-hint`}
        disabled={reply.isPending}
        className={sellerField.textarea}
        onChange={(event) => setContent(event.target.value)}
      />
      <p
        id={`${id}-hint`}
        className={error ? sellerField.error : sellerField.hint}
        role={error ? "alert" : undefined}
      >
        {error ??
          t("replyHint", { count: content.trim().length, max: REPLY_MAX })}
      </p>
      <div className="flex gap-2">
        <button
          type="submit"
          className={sellerButton.primary}
          disabled={reply.isPending}
        >
          {reply.isPending ? t("replySending") : t("replySubmit")}
        </button>
        <button
          type="button"
          className={sellerButton.outline}
          disabled={reply.isPending}
          onClick={() => {
            setOpen(false)
            setError(undefined)
          }}
        >
          {t("replyCancel")}
        </button>
      </div>
    </form>
  )
}
