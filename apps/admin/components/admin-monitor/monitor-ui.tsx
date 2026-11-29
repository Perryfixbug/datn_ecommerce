"use client"

import { useTranslations } from "next-intl"
import type { ReactNode } from "react"

import { classifyError } from "./monitor-utils"

// Thành phần trình bày dùng chung trong nhóm màn hình giám sát, theo token Figma.

export type BadgeTone = "green" | "amber" | "red" | "gray"

const BADGE_TONES: Record<BadgeTone, string> = {
  green: "bg-[#e8f3ee] text-[#247456]",
  amber: "bg-[#fbf0dc] text-[#a16207]",
  red: "bg-[#fde8e6] text-[#b42318]",
  gray: "bg-[#f3efe9] text-[#6b6863]",
}

export function MonitorBadge({
  tone,
  children,
}: {
  tone: BadgeTone
  children: ReactNode
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${BADGE_TONES[tone]}`}
    >
      {children}
    </span>
  )
}

export function PageHeading({
  title,
  description,
  actions,
}: {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[28px] leading-tight font-bold tracking-tight text-[#252821] md:text-[36px]">
          {title}
        </h1>
        {description && (
          <p className="mt-1.5 text-sm text-[#6b6863]">{description}</p>
        )}
      </div>
      {actions}
    </div>
  )
}

export function MonitorCard({
  title,
  description,
  actions,
  children,
  className = "",
}: {
  title?: ReactNode
  description?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section
      className={`rounded-lg border border-[#ddd5cb] bg-[#f3efe9] p-5 ${className}`}
    >
      {(title || actions) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            {title && (
              <h2 className="text-lg font-semibold text-[#252821]">{title}</h2>
            )}
            {description && (
              <p className="mt-0.5 text-xs text-[#6b6863]">{description}</p>
            )}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  )
}

export function FilterChip({
  active,
  onClick,
  children,
  count,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
  count?: number
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors ${
        active
          ? "border-[#65be9c] bg-[#e8f3ee] text-[#163a2d]"
          : "border-[#d8ccbe] bg-white text-[#252821] hover:bg-[#f3efe9]"
      }`}
    >
      {children}
      {count !== undefined && (
        <span className="text-xs text-[#6b6863]">{count}</span>
      )}
    </button>
  )
}

export const primaryButton =
  "inline-flex h-11 items-center justify-center rounded-full bg-[#65be9c] px-6 text-sm font-semibold text-[#163a2d] transition-colors hover:bg-[#58b08f] disabled:cursor-not-allowed disabled:opacity-60"
export const outlineButton =
  "inline-flex h-11 items-center justify-center rounded-full border border-[#d8ccbe] bg-white px-6 text-sm font-semibold text-[#252821] transition-colors hover:bg-[#f3efe9] disabled:cursor-not-allowed disabled:opacity-60"
export const fieldClass =
  "h-11 w-full rounded-lg border border-[#ddd5cb] bg-white px-3 text-sm text-[#252821] outline-none focus:border-[#65be9c] focus:ring-2 focus:ring-[#65be9c]/30 aria-invalid:border-[#b42318]"

/** Trạng thái tải / lỗi / rỗng thống nhất cho mọi khối dữ liệu. */
export function QueryState({
  isPending,
  error,
  isEmpty,
  emptyText,
  notFoundText,
  onRetry,
  children,
}: {
  isPending: boolean
  error: unknown
  isEmpty?: boolean
  emptyText?: ReactNode
  /** Thay thông điệp 404 mặc định (API chưa mở) khi 404 mang nghĩa không tìm thấy. */
  notFoundText?: ReactNode
  onRetry?: () => void
  children: ReactNode
}) {
  const t = useTranslations("adminMonitor.state")
  if (isPending)
    return (
      <p role="status" className="px-1 py-6 text-sm text-[#6b6863]">
        {t("loading")}
      </p>
    )
  if (error) {
    const failure = classifyError(error)
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#f3c7c1] bg-[#fde8e6] px-4 py-3 text-sm text-[#b42318]"
      >
        <span>
          {failure === "notOpen"
            ? (notFoundText ?? t("notOpen"))
            : failure === "forbidden"
              ? t("forbidden")
              : t("error")}
        </span>
        {onRetry && failure === "generic" && (
          <button
            type="button"
            onClick={onRetry}
            className="font-semibold underline"
          >
            {t("retry")}
          </button>
        )}
      </div>
    )
  }
  if (isEmpty)
    return (
      <p className="px-1 py-6 text-center text-sm text-[#6b6863]">
        {emptyText ?? t("empty")}
      </p>
    )
  return <>{children}</>
}

export function Pager({
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  summary,
  disabled,
}: {
  hasPrev: boolean
  hasNext: boolean
  onPrev: () => void
  onNext: () => void
  summary?: ReactNode
  disabled?: boolean
}) {
  const t = useTranslations("adminMonitor.pager")
  return (
    <nav
      aria-label={t("label")}
      className="flex flex-wrap items-center justify-between gap-3 text-sm text-[#6b6863]"
    >
      <span>{summary}</span>
      <div className="flex gap-2">
        <button
          type="button"
          className="h-9 rounded-lg border border-[#ddd5cb] bg-white px-3 text-[#252821] disabled:opacity-50"
          disabled={!hasPrev || disabled}
          onClick={onPrev}
        >
          {t("prev")}
        </button>
        <button
          type="button"
          className="h-9 rounded-lg border border-[#ddd5cb] bg-white px-3 text-[#252821] disabled:opacity-50"
          disabled={!hasNext || disabled}
          onClick={onNext}
        >
          {t("next")}
        </button>
      </div>
    </nav>
  )
}

export const tableHeadClass =
  "bg-[#fbf8f3] text-[11px] font-semibold tracking-wide text-[#6b6863] uppercase"
