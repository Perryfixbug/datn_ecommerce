"use client"

import { useSellerStoresList } from "@shared/api-client/shop"
import { useTranslations } from "next-intl"

import { Link } from "@/i18n/navigation"

import { getSellerErrorInfo } from "./seller-helpers"
import { SellerNotice, sellerButton } from "./seller-ui"
import { StoreFilter } from "./store-filter"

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

/**
 * Trang theo cửa hàng khi chưa có cửa hàng đang chọn. Provider tự chọn cửa hàng
 * đầu tiên ngay khi danh sách tải xong; trong lúc chờ hiện ô chọn tại chỗ. Chưa
 * có cửa hàng nào thì dẫn sang "Cửa hàng của tôi".
 */
export function SellerSelectStore() {
  const t = useTranslations("seller.common")
  const stores = useSellerStoresList()
  const first = stores.data?.items[0]

  if (stores.isSuccess && !first)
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
  return (
    <SellerNotice>
      <span className="flex flex-wrap items-center gap-3">
        {t("pickStore")}
        <StoreFilter />
      </span>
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
