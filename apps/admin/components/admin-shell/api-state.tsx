"use client"

import { useTranslations } from "next-intl"

import { getApiErrorKind } from "./api-error"

/** Khối báo lỗi tải dữ liệu dùng chung cho các màn hình của shell. */
export function ApiErrorNotice({
  error,
  onRetry,
  className = "",
}: {
  error: unknown
  onRetry?: () => void
  className?: string
}) {
  const t = useTranslations("adminShell.states")
  const kind = getApiErrorKind(error)
  return (
    <div
      role="alert"
      className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#f3c5bf] bg-[#fde8e6] px-4 py-3 text-sm text-[#b42318] ${className}`}
    >
      <span>{t(kind)}</span>
      {onRetry && kind === "generic" && (
        <button
          type="button"
          onClick={onRetry}
          className="font-semibold underline-offset-2 hover:underline"
        >
          {t("retry")}
        </button>
      )}
    </div>
  )
}
