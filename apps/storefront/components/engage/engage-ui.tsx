"use client"

import { Star } from "lucide-react"
import { useTranslations } from "next-intl"
import type { ReactNode } from "react"

import { readEngageError } from "./engage-helpers"

// Thành phần giao diện nhỏ dùng chung cho đánh giá, tin nhắn, thông báo và hỗ
// trợ. Màu theo khung Figma Anhà.

export const engagePill =
  "inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[#65be9c] px-5 text-sm font-semibold text-[#163a2d] transition hover:bg-[#58b08f] disabled:cursor-not-allowed disabled:opacity-50"

export const engageOutline =
  "inline-flex h-9 items-center justify-center gap-2 rounded-md border border-[#d8ccbe] bg-[#fbf8f3] px-4 text-xs font-semibold text-[#247456] transition hover:bg-[#e3efe8] disabled:cursor-not-allowed disabled:opacity-50"

export const engageField =
  "w-full rounded-md border border-[#d8ccbe] bg-[#fbf8f3] px-3 py-2 text-sm text-[#252821] placeholder:text-[#8a857d] focus-visible:border-[#247456] focus-visible:outline-none disabled:opacity-60"

/** Văn bản lỗi đã dịch cho lỗi API. */
export function useEngageErrorText() {
  const t = useTranslations("engage.errors")
  return (error: unknown, fallback?: string) => {
    const parsed = readEngageError(error)
    if (parsed.kind === "notOpen") return t("notOpen")
    if (parsed.kind === "unauthorized") return t("unauthorized")
    if (parsed.kind === "network") return t("network")
    return parsed.message ?? fallback ?? t("generic")
  }
}

export function Stars({
  value,
  size = 12,
  label,
}: {
  value: number
  size?: number
  label?: string
}) {
  const t = useTranslations("engage.reviews")
  return (
    <span
      role="img"
      aria-label={label ?? t("starsLabel", { value })}
      className="inline-flex items-center gap-0.5"
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          size={size}
          aria-hidden
          className={
            star <= Math.round(value)
              ? "fill-[#e0a526] text-[#e0a526]"
              : "text-[#c9bfb2]"
          }
        />
      ))}
    </span>
  )
}

/** Chọn số sao 1–5 bằng nhóm radio để giữ khả năng truy cập bàn phím. */
export function StarPicker({
  value,
  onChange,
  disabled,
  name,
}: {
  value: number
  onChange: (value: number) => void
  disabled?: boolean
  name: string
}) {
  const t = useTranslations("engage.reviews")
  return (
    <fieldset className="flex items-center gap-1" disabled={disabled}>
      <legend className="sr-only">{t("ratingLegend")}</legend>
      {[1, 2, 3, 4, 5].map((star) => (
        <label key={star} className="cursor-pointer">
          <input
            type="radio"
            name={name}
            value={star}
            checked={value === star}
            onChange={() => onChange(star)}
            className="peer sr-only"
          />
          <span className="sr-only">{t("starsLabel", { value: star })}</span>
          <Star
            size={22}
            aria-hidden
            className={`rounded-sm peer-focus-visible:outline-2 peer-focus-visible:outline-[#247456] ${
              star <= value ? "fill-[#e0a526] text-[#e0a526]" : "text-[#c9bfb2]"
            }`}
          />
        </label>
      ))}
    </fieldset>
  )
}

function Notice({
  children,
  retry,
  tone = "error",
}: {
  children: ReactNode
  retry?: () => void
  tone?: "error" | "muted"
}) {
  const t = useTranslations("engage.common")
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className="flex flex-wrap items-center gap-3 rounded-md border border-[#d8ccbe] bg-[#f3efe9] p-4 text-sm text-[#252821]"
    >
      <span>{children}</span>
      {retry && (
        <button
          type="button"
          className="font-semibold text-[#247456] underline"
          onClick={retry}
        >
          {t("retry")}
        </button>
      )}
    </div>
  )
}

/** Hiển thị loading/lỗi cho một truy vấn; trả null khi đã có dữ liệu. */
export function QueryStatus({
  isPending,
  error,
  loading,
  retry,
}: {
  isPending: boolean
  error: unknown
  loading: string
  retry?: () => void
}) {
  const text = useEngageErrorText()
  if (error) return <Notice retry={retry}>{text(error)}</Notice>
  if (isPending)
    return (
      <p role="status" className="text-sm text-[#6b6863]">
        {loading}
      </p>
    )
  return null
}

export function FieldHint({
  children,
  error,
  id,
}: {
  children: ReactNode
  error?: boolean
  id?: string
}) {
  return (
    <p
      id={id}
      role={error ? "alert" : undefined}
      className={`text-xs ${error ? "text-[#b42318]" : "text-[#6b6863]"}`}
    >
      {children}
    </p>
  )
}

export function formatDate(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(value))
}

export function formatDateTime(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(value))
}
