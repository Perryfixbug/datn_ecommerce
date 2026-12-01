import { useTranslations } from "next-intl"
import type { ReactNode } from "react"

export type ShopStateKind =
  | "loading"
  | "empty"
  | "unavailable"
  | "unauthorized"
  | "error"

/**
 * Khối trạng thái tải/rỗng/lỗi dùng chung cho các màn hình mua sắm. 404 hiển
 * thị "API nghiệp vụ chưa được mở" vì handler backend có thể chưa sẵn sàng.
 */
export function ShopState({
  kind,
  message,
  onRetry,
  children,
}: {
  kind: ShopStateKind
  message?: string
  onRetry?: () => void
  children?: ReactNode
}) {
  const t = useTranslations("shop.state")
  const danger = kind === "error"
  return (
    <div
      role={danger ? "alert" : "status"}
      className={`rounded-lg px-5 py-8 text-center text-sm ${
        danger
          ? "border border-[#f1c7c2] bg-[#fdf3f2] text-[#b42318]"
          : "bg-[#f3efe9] text-[#6b6863]"
      }`}
    >
      <p>{message ?? t(kind)}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 font-semibold text-[#247456] hover:underline"
        >
          {t("retry")}
        </button>
      )}
      {children}
    </div>
  )
}
