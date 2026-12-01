"use client"

import { useSellerStoresList } from "@shared/api-client/shop"
import { useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
import { useEffect } from "react"

import { Link, usePathname, useRouter } from "@/i18n/navigation"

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

/** Trang cần `?store=` nhưng chưa chọn cửa hàng. */
/**
 * Trang theo cửa hàng mà URL chưa có `?store=`. Trang danh sách (`auto`) tự
 * dùng cửa hàng đang hiện trên header (cửa hàng đầu tiên) để khỏi phải sang
 * "Cửa hàng của tôi"; trang chi tiết thì chỉ hiện ô chọn để không mở nhầm
 * cửa hàng. Chưa có cửa hàng nào thì vẫn dẫn sang "Cửa hàng của tôi".
 */
export function SellerSelectStore({ auto = true }: { auto?: boolean }) {
  const t = useTranslations("seller.common")
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const stores = useSellerStoresList()
  const first = stores.data?.items[0]

  useEffect(() => {
    if (!auto || !first) return
    const query: Record<string, string> = {}
    params.forEach((value, key) => {
      query[key] = value
    })
    router.replace({ pathname, query: { ...query, store: first.storeId } })
  }, [auto, first, params, pathname, router])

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
