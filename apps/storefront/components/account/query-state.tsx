"use client"

import { useTranslations } from "next-intl"

import { outlineButtonClass, useApiErrorText } from "./form-controls"

/** Khung chờ tải dạng khối cho các thẻ trong trang tài khoản. */
export function AccountSkeleton({ rows = 3 }: { rows?: number }) {
  const t = useTranslations("account.common")
  return (
    <div role="status" aria-label={t("loading")} className="grid gap-3">
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className="h-20 animate-pulse rounded-lg bg-[#f3efe9]"
        />
      ))}
    </div>
  )
}

/** Trạng thái lỗi tải dữ liệu, kèm lý do theo mã HTTP và nút thử lại. */
export function AccountLoadError({
  title,
  error,
  onRetry,
}: {
  title: string
  error: unknown
  onRetry: () => void
}) {
  const t = useTranslations("account.common")
  const apiError = useApiErrorText()
  return (
    <div
      role="alert"
      className="grid justify-items-start gap-2 rounded-lg border border-[#ddd5cb] bg-[#fbf8f3] p-5 text-sm"
    >
      <p className="font-semibold text-[#b42318]">{title}</p>
      <p className="text-[#6b6863]">{apiError(error)}</p>
      <button type="button" onClick={onRetry} className={outlineButtonClass}>
        {t("retry")}
      </button>
    </div>
  )
}
