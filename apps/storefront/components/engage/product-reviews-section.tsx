"use client"

import { useTranslations } from "next-intl"

import { ReviewsBoard } from "./reviews-board"

/** Đánh giá sản phẩm công khai (GET /products/{productId}/reviews). */
export function ProductReviewsSection({ productId }: { productId: string }) {
  const t = useTranslations("engage.reviews")
  return (
    <ReviewsBoard
      title={t("productTitle")}
      target={{ kind: "product", productId }}
    />
  )
}
