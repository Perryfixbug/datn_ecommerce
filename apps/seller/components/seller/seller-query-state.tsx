"use client"

import { useTranslations } from "next-intl"

import { Link } from "@/i18n/navigation"

import { getSellerErrorInfo } from "./seller-helpers"
import { SellerNotice, sellerButton } from "./seller-ui"

/** Lỗi truy vấn: 404 → API chưa mở, 403 → thiếu quyền, kèm nút thử lại. */
export function SellerQueryError({
  error,
  onRetry,
}: {
  error: unknown
  onRetry?: () => void
}) {
  const t = useTranslations("seller.errors")
  const info = getSellerErrorInfo(error)
  return (
    <SellerNotice
      role="alert"
      tone={info.kind === "notOpen" ? "neutral" : "red"}
      action={
        onRetry && info.kind !== "notOpen" ? (
          <button
            type="button"
            className={sellerButton.small}
            onClick={onRetry}
          >
            {t("retry")}
          </button>
        ) : undefined
      }
    >
      {t(info.kind)}
    </SellerNotice>
  )
}

/** Trang cần `?store=` nhưng chưa chọn cửa hàng. */
export function SellerSelectStore() {
  const t = useTranslations("seller.common")
  return (
    <SellerNotice>
      {t.rich("selectStore", {
        link: (chunks) => (
          <Link
            href="/stores"
            className="font-semibold text-[#247456] underline"
          >
            {chunks}
          </Link>
        ),
      })}
    </SellerNotice>
  )
}

/** Thông báo lỗi cho mutation: ưu tiên message backend khi không phải lỗi hạ tầng. */
export function useSellerMutationErrorMessage() {
  const t = useTranslations("seller.errors")
  return (error: unknown, fallback: string) => {
    const info = getSellerErrorInfo(error)
    if (info.kind === "notOpen" || info.kind === "network") return t(info.kind)
    return info.message ?? fallback
  }
}
