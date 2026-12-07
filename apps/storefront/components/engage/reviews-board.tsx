"use client"

import { keepPreviousData } from "@tanstack/react-query"
import {
  useShopProductReviewsListProductReviews,
  useShopStoreReviewsListStoreReviews,
  type ShopProductReviewsListProductReviewsQueryResult,
} from "@shared/api-client/shop"
import { AnhaSelect } from "@shared/ui/components/anha-select"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useId, useState } from "react"

import { safeImageUrl } from "@/components/commerce/commerce-helpers"
import { LocalizedMediaGallery } from "@/components/media/localized-media-gallery"

import {
  formatAverage,
  initialOf,
  nextCursorStack,
  previousCursorStack,
  ratingRows,
  type CursorStack,
} from "./engage-helpers"
import { engageField, formatDate, QueryStatus, Stars } from "./engage-ui"

type ReviewPage = ShopProductReviewsListProductReviewsQueryResult
type Review = ReviewPage["items"][number]

export type ReviewTarget =
  | { kind: "product"; productId: string }
  | { kind: "store"; storeId: string }

const PAGE_SIZE = 10

/**
 * Khối đánh giá công khai: tóm tắt điểm, phân bố sao, lọc theo sao/ảnh và
 * danh sách phân trang theo cursor. Dùng chung cho đánh giá sản phẩm và cửa
 * hàng; chỉ hook ứng với `target` được bật.
 */
export function ReviewsBoard({
  title,
  target,
}: {
  title: string
  target: ReviewTarget
}) {
  const t = useTranslations("engage.reviews")
  const locale = useLocale()
  const titleId = useId()
  const filterId = useId()
  const [rating, setRating] = useState<number>()
  const [withImages, setWithImages] = useState(false)
  const [stack, setStack] = useState<CursorStack>([undefined])
  const cursor = stack[stack.length - 1]
  const params = {
    limit: PAGE_SIZE,
    ...(cursor ? { cursor } : {}),
    ...(rating ? { rating } : {}),
    ...(withImages ? { withImages: true } : {}),
  }
  const productQuery = useShopProductReviewsListProductReviews(
    target.kind === "product" ? target.productId : "",
    params,
    {
      query: {
        enabled: target.kind === "product",
        retry: false,
        placeholderData: keepPreviousData,
      },
    }
  )
  const storeQuery = useShopStoreReviewsListStoreReviews(
    target.kind === "store" ? target.storeId : "",
    params,
    {
      query: {
        enabled: target.kind === "store",
        retry: false,
        placeholderData: keepPreviousData,
      },
    }
  )
  const query = target.kind === "product" ? productQuery : storeQuery
  const page = query.data
  const summary = page?.summary
  const average = summary ? formatAverage(summary.average, locale) : null

  function resetTo(next: () => void) {
    next()
    setStack([undefined])
  }

  return (
    <section aria-labelledby={titleId} className="space-y-5 text-[#252821]">
      <h2 id={titleId} className="text-xl font-bold md:text-2xl">
        {title}
      </h2>
      {summary && (
        <div className="grid gap-5 rounded-md bg-[#f3efe9] p-5 md:grid-cols-[1fr_minmax(0,320px)] md:items-center">
          <div className="flex flex-wrap items-baseline gap-3">
            {average ? (
              <>
                <strong className="text-3xl font-bold text-[#247456]">
                  {average}
                </strong>
                <span className="text-xs text-[#6b6863]">{t("outOf")}</span>
                <Stars value={summary.average ?? 0} size={14} />
              </>
            ) : (
              <span className="text-sm text-[#6b6863]">{t("noRating")}</span>
            )}
            <span className="text-xs text-[#6b6863]">
              {t("total", { count: summary.total })}
            </span>
          </div>
          <ul className="space-y-1" aria-label={t("breakdown")}>
            {ratingRows(summary.breakdown).map((row) => (
              <li
                key={row.stars}
                className="grid grid-cols-[auto_1fr_3rem] items-center gap-2 text-[11px] text-[#6b6863]"
              >
                <Stars value={row.stars} size={10} />
                <span
                  aria-hidden
                  className="h-1.5 overflow-hidden rounded-full bg-[#e6ded3]"
                >
                  <span
                    className="block h-full rounded-full bg-[#65be9c]"
                    style={{ width: `${row.percent}%` }}
                  />
                </span>
                <span className="text-right">{row.count}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <label className="flex items-center gap-2 text-xs text-[#6b6863]">
          <input
            type="checkbox"
            checked={withImages}
            className="accent-[#247456]"
            onChange={(event) =>
              resetTo(() => setWithImages(event.target.checked))
            }
          />
          {t("withImages")}
        </label>
        <label className="sr-only" htmlFor={filterId}>
          {t("ratingFilter")}
        </label>
        <AnhaSelect
          id={filterId}
          value={rating === undefined ? "" : String(rating)}
          className={`${engageField} h-9 w-auto py-1 text-xs text-[#247456]`}
          onValueChange={(next) =>
            resetTo(() => setRating(next ? Number(next) : undefined))
          }
          options={[
            {
              value: "",
              label: summary
                ? `${t("allRatings")} (${summary.total})`
                : t("allRatings"),
            },
            // Số đánh giá cạnh mỗi mức sao lấy từ thống kê toàn bộ (không đổi
            // theo bộ lọc) để người mua biết trước mức nào có đánh giá.
            ...(summary
              ? ratingRows(summary.breakdown).map((row) => ({
                  value: String(row.stars),
                  label: `${t("ratingOption", { value: row.stars })} (${row.count})`,
                }))
              : [5, 4, 3, 2, 1].map((value) => ({
                  value: String(value),
                  label: t("ratingOption", { value }),
                }))),
          ]}
        />
      </div>
      <QueryStatus
        isPending={query.isPending}
        error={query.error}
        loading={t("loading")}
        retry={() => void query.refetch()}
      />
      {page && !page.items.length && (
        <p className="text-sm text-[#6b6863]">
          {rating || withImages ? t("emptyFiltered") : t("empty")}
        </p>
      )}
      {page && page.items.length > 0 && (
        <ul
          className={`divide-y divide-[#ddd5cb] ${query.isFetching ? "opacity-60" : ""}`}
          aria-busy={query.isFetching}
        >
          {page.items.map((review) => (
            <ReviewItem key={review.reviewId} review={review} locale={locale} />
          ))}
        </ul>
      )}
      {page && (stack.length > 1 || page.nextCursor) && (
        <nav
          aria-label={t("pagination")}
          className="flex items-center justify-center gap-2"
        >
          <button
            type="button"
            aria-label={t("previous")}
            disabled={stack.length <= 1 || query.isFetching}
            className="grid size-8 place-items-center rounded-md border border-[#d8ccbe] bg-[#fbf8f3] text-[#247456] disabled:opacity-40"
            onClick={() => setStack(previousCursorStack)}
          >
            <ChevronLeft size={14} aria-hidden />
          </button>
          <span
            aria-current="page"
            className="grid size-8 place-items-center rounded-md border border-[#247456] bg-[#e3efe8] text-xs font-semibold text-[#247456]"
          >
            {stack.length}
          </span>
          <button
            type="button"
            aria-label={t("next")}
            disabled={!page.nextCursor || query.isFetching}
            className="grid size-8 place-items-center rounded-md border border-[#d8ccbe] bg-[#fbf8f3] text-[#247456] disabled:opacity-40"
            onClick={() => {
              if (page.nextCursor)
                setStack((value) => nextCursorStack(value, page.nextCursor!))
            }}
          >
            <ChevronRight size={14} aria-hidden />
          </button>
        </nav>
      )}
    </section>
  )
}

function ReviewItem({ review, locale }: { review: Review; locale: string }) {
  const t = useTranslations("engage.reviews")
  return (
    <li className="grid grid-cols-[auto_1fr] gap-3 py-5">
      <span
        aria-hidden
        className="grid size-8 place-items-center rounded-full bg-[#e3efe8] text-xs font-semibold text-[#247456]"
      >
        {initialOf(review.reviewerName)}
      </span>
      <div className="min-w-0 space-y-1.5">
        <strong className="block text-sm">{review.reviewerName}</strong>
        <Stars value={review.rating} />
        <p className="text-[11px] text-[#6b6863]">
          <time dateTime={review.createdAt}>
            {formatDate(review.createdAt, locale)}
          </time>
          {review.variantName &&
            ` · ${t("variant", { name: review.variantName })}`}
        </p>
        <p className="text-sm whitespace-pre-wrap">{review.content}</p>
        {review.imageUrls.length > 0 && (
          <div role="group" aria-label={t("images")}>
            <LocalizedMediaGallery
              urls={review.imageUrls.flatMap((url) => safeImageUrl(url) ?? [])}
              item={`${t("image")} {index}`}
              size={64}
            />
          </div>
        )}
        {review.reply && (
          <div className="mt-2 rounded-sm bg-[#f3efe9] p-3 text-xs">
            <strong className="block font-semibold text-[#247456]">
              {t("sellerReply")}
            </strong>
            <p className="mt-1 whitespace-pre-wrap">{review.reply.content}</p>
          </div>
        )}
      </div>
    </li>
  )
}
