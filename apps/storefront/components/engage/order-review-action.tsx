"use client"

import { useQueryClient } from "@tanstack/react-query"
import {
  getShopOrderReviewsGetOrderReviewStatusQueryKey,
  useShopOrderReviewsCreateProductReview,
  useShopOrderReviewsCreateStoreReview,
  useShopOrderReviewsGetOrderReviewStatus,
  type ShopOrderReviewsGetOrderReviewStatusQueryResult,
} from "@shared/api-client/shop"
import * as shop from "@shared/api-contract/shop"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@shared/ui/components/dialog"
import { Star } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useId, useState } from "react"
import { toast } from "sonner"

import { LineThumb } from "@/components/commerce/commerce-ui"
import { BuyerMediaUploadList } from "@/components/media/buyer-media-upload"

import {
  readEngageError,
  urlListValid,
  validRating,
  validText,
} from "./engage-helpers"
import {
  engageField,
  engagePill,
  FieldHint,
  formatDate,
  formatDateTime,
  QueryStatus,
  StarPicker,
  Stars,
  useEngageErrorText,
} from "./engage-ui"

type Status = ShopOrderReviewsGetOrderReviewStatusQueryResult
type OwnReview = NonNullable<Status["storeReview"]>

const CONTENT_MAX = shop.shopOrderReviewsCreateProductReviewBodyContentMax
const URL_LIMITS = {
  max: shop.shopOrderReviewsCreateProductReviewBodyImageUrlsMax,
  itemMax: shop.shopOrderReviewsCreateProductReviewBodyImageUrlsItemMax,
  pattern: shop.shopOrderReviewsCreateProductReviewBodyImageUrlsItemRegExp,
}

/**
 * Nút đánh giá cho một đơn shop: đọc trạng thái đủ điều kiện, hạn và đánh giá
 * đã gửi; hộp thoại đánh giá từng dòng biến thể (R-25) và cửa hàng. Đánh giá
 * công bố ngay, không sửa sau khi gửi (R-18). Không hiển thị gì khi API chưa
 * mở hoặc đơn chưa đủ điều kiện và chưa có đánh giá.
 */
export function OrderReviewAction({
  orderId,
  orderCode,
  storeId,
}: {
  orderId: string
  /** Mã đơn shop (DS…), dùng làm thư mục ảnh đánh giá khi tải lên. */
  orderCode: string
  storeId: string
}) {
  const t = useTranslations("engage.orderReview")
  const [open, setOpen] = useState(false)
  const status = useShopOrderReviewsGetOrderReviewStatus(orderId, storeId, {
    query: { retry: false },
  })
  const data = status.data
  if (!data) return null
  const reviewed =
    data.storeReview !== null || data.lines.some((item) => item.review)
  if (!data.canReview && !reviewed) return null
  const allDone =
    data.storeReview !== null && data.lines.every((item) => item.review)

  return (
    <>
      <button
        type="button"
        className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#65be9c] px-6 text-sm font-semibold text-[#163a2d] transition hover:bg-[#58b08f]"
        onClick={() => setOpen(true)}
      >
        <Star size={16} aria-hidden />
        {data.canReview && !allDone ? t("trigger") : t("view")}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto bg-[#f9f6f2] text-[#252821] sm:max-w-2xl">
          <DialogTitle>{t("title", { store: data.storeName })}</DialogTitle>
          <DialogDescription>
            <Deadline status={data} />
          </DialogDescription>
          <QueryStatus
            isPending={false}
            error={status.error}
            loading=""
            retry={() => void status.refetch()}
          />
          <div className="space-y-4">
            {data.lines.map((line) => (
              <section
                key={line.variantId}
                className="space-y-3 rounded-md border border-[#d8ccbe] bg-[#f3efe9] p-4"
              >
                <div className="flex items-center gap-3">
                  <LineThumb src={line.imageUrl} size="sm" />
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold">
                      {line.productName}
                    </h3>
                    <p className="text-xs text-[#6b6863]">
                      {t("variant", { name: line.variantName })}
                    </p>
                  </div>
                </div>
                {line.review ? (
                  <SubmittedReview review={line.review} />
                ) : data.canReview ? (
                  <ReviewForm
                    orderId={orderId}
                    orderCode={orderCode}
                    storeId={storeId}
                    variantId={line.variantId}
                  />
                ) : (
                  <p className="text-xs text-[#6b6863]">{t("closed")}</p>
                )}
              </section>
            ))}
            <section className="space-y-3 rounded-md border border-[#d8ccbe] bg-[#f3efe9] p-4">
              <h3 className="text-sm font-semibold">
                {t("storeSection", { store: data.storeName })}
              </h3>
              {data.storeReview ? (
                <SubmittedReview review={data.storeReview} />
              ) : data.canReview ? (
                <ReviewForm
                  orderId={orderId}
                  orderCode={orderCode}
                  storeId={storeId}
                />
              ) : (
                <p className="text-xs text-[#6b6863]">{t("closed")}</p>
              )}
            </section>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

function Deadline({ status }: { status: Status }) {
  const t = useTranslations("engage.orderReview")
  const locale = useLocale()
  if (!status.canReview) return t("deadlinePassed")
  return status.reviewDeadline
    ? t("deadline", { date: formatDateTime(status.reviewDeadline, locale) })
    : t("noEdit")
}

function SubmittedReview({ review }: { review: OwnReview }) {
  const t = useTranslations("engage.orderReview")
  const locale = useLocale()
  return (
    <div className="space-y-1.5 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Stars value={review.rating} />
        <span className="text-[11px] text-[#6b6863]">
          {t("submittedAt", { date: formatDate(review.createdAt, locale) })}
        </span>
      </div>
      <p className="whitespace-pre-wrap">{review.content}</p>
      {review.imageUrls.length > 0 && (
        <p className="text-xs text-[#6b6863]">
          {t("imageCount", { count: review.imageUrls.length })}
        </p>
      )}
      {review.reply && (
        <div className="rounded-sm bg-[#fbf8f3] p-3 text-xs">
          <strong className="block text-[#247456]">{t("sellerReply")}</strong>
          <p className="mt-1 whitespace-pre-wrap">{review.reply.content}</p>
        </div>
      )}
    </div>
  )
}

/** Form đánh giá một dòng biến thể (có variantId) hoặc cửa hàng (không có). */
function ReviewForm({
  orderId,
  orderCode,
  storeId,
  variantId,
}: {
  orderId: string
  orderCode: string
  storeId: string
  variantId?: string
}) {
  const t = useTranslations("engage.orderReview")
  const errorText = useEngageErrorText()
  const client = useQueryClient()
  const id = useId()
  const [rating, setRating] = useState(0)
  const [content, setContent] = useState("")
  const [urls, setUrls] = useState<string[]>([])
  const [formError, setFormError] = useState<string>()
  const urlsOk = urlListValid(urls, URL_LIMITS)
  const callbacks = {
    onSuccess: async () => {
      toast.success(t("success"))
      await client.invalidateQueries({
        queryKey: getShopOrderReviewsGetOrderReviewStatusQueryKey(
          orderId,
          storeId
        ),
      })
    },
    onError: (error: unknown) => {
      const parsed = readEngageError(error)
      if (parsed.kind === "unauthorized") return
      setFormError(
        parsed.kind === "conflict"
          ? (parsed.message ?? t("conflict"))
          : errorText(error)
      )
    },
  }
  const productReview = useShopOrderReviewsCreateProductReview({
    mutation: callbacks,
  })
  const storeReview = useShopOrderReviewsCreateStoreReview({
    mutation: callbacks,
  })
  const pending = productReview.isPending || storeReview.isPending
  const valid = validRating(rating) && validText(content, CONTENT_MAX) && urlsOk

  return (
    <form
      method="post"
      noValidate
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (!valid) return
        setFormError(undefined)
        const body = {
          rating,
          content: content.trim(),
          ...(urls.length ? { imageUrls: urls } : {}),
        }
        if (variantId)
          productReview.mutate({
            orderId,
            storeId,
            data: { variantId, ...body },
          })
        else storeReview.mutate({ orderId, storeId, data: body })
      }}
    >
      <fieldset disabled={pending} className="space-y-3">
        <StarPicker name={`${id}-rating`} value={rating} onChange={setRating} />
        <div className="space-y-1.5">
          <label
            htmlFor={`${id}-content`}
            className="block text-sm font-medium"
          >
            {t("content")}
          </label>
          <textarea
            id={`${id}-content`}
            rows={3}
            maxLength={CONTENT_MAX}
            value={content}
            className={engageField}
            onChange={(event) => setContent(event.target.value)}
          />
        </div>
        <BuyerMediaUploadList
          purpose="review-image"
          context={{ orderCode }}
          label={t("images")}
          value={urls}
          onChange={setUrls}
          max={URL_LIMITS.max}
          disabled={pending}
          invalid={!urlsOk}
        />
      </fieldset>
      {formError && <FieldHint error>{formError}</FieldHint>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <FieldHint>{t("noEdit")}</FieldHint>
        <button
          type="submit"
          className={engagePill}
          disabled={!valid || pending}
        >
          {pending ? t("submitting") : t("submit")}
        </button>
      </div>
    </form>
  )
}
