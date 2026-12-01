"use client"

import { useTranslations } from "next-intl"

import { ReviewsBoard } from "./reviews-board"

/** Đánh giá cửa hàng công khai (GET /stores/{storeId}/reviews). */
export function StoreReviewsSection({ storeId }: { storeId: string }) {
  const t = useTranslations("engage.reviews")
  return (
    <ReviewsBoard title={t("storeTitle")} target={{ kind: "store", storeId }} />
  )
}
