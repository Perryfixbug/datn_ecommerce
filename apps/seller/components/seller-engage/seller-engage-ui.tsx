"use client"

import { Loader2, Star } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState, type ReactNode } from "react"

import { sellerButton } from "@/components/seller/seller-ui"

/** Ô tải dữ liệu theo token thẻ người bán. */
export function EngageLoading({ label }: { label?: string }) {
  const t = useTranslations("sellerEngage.common")
  return (
    <div
      role="status"
      className="flex items-center gap-2 rounded-lg bg-[#f3efe9] p-5 text-sm text-[#6b6863]"
    >
      <Loader2 className="size-4 animate-spin" aria-hidden />
      {label ?? t("loading")}
    </div>
  )
}

/** Hàng sao chỉ đọc; chữ cho trình đọc màn hình do nơi gọi cung cấp. */
export function StarRow({
  rating,
  label,
  size = 15,
}: {
  rating: number
  label: string
  size?: number
}) {
  return (
    <span role="img" aria-label={label} className="inline-flex gap-0.5">
      {[1, 2, 3, 4, 5].map((value) => (
        <Star
          key={value}
          size={size}
          aria-hidden
          className={
            value <= rating
              ? "fill-[#e0a526] text-[#e0a526]"
              : "fill-transparent text-[#cfc5b8]"
          }
        />
      ))}
    </span>
  )
}

/**
 * Chồng cursor cho API chỉ có `nextCursor`: phần tử cuối là cursor trang
 * đang xem (undefined = trang đầu).
 */
export function useCursorStack() {
  const [stack, setStack] = useState<(string | undefined)[]>([undefined])
  return {
    cursor: stack.at(-1),
    canGoBack: stack.length > 1,
    backIsFirst: stack.length === 2,
    next: (cursor: string) => setStack((current) => [...current, cursor]),
    back: () =>
      setStack((current) =>
        current.length > 1 ? current.slice(0, -1) : current
      ),
    reset: () => setStack([undefined]),
  }
}

export function EngagePager({
  summary,
  pager,
  nextCursor,
  disabled,
}: {
  summary?: ReactNode
  pager: ReturnType<typeof useCursorStack>
  nextCursor: string | null | undefined
  disabled?: boolean
}) {
  const t = useTranslations("sellerEngage.common")
  if (!summary && !pager.canGoBack && !nextCursor) return null
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-[#6b6863]">{summary}</p>
      <div className="flex gap-2">
        {pager.canGoBack && (
          <button
            type="button"
            className={sellerButton.small}
            disabled={disabled}
            onClick={pager.back}
          >
            {pager.backIsFirst ? t("first") : t("previous")}
          </button>
        )}
        {nextCursor && (
          <button
            type="button"
            className={sellerButton.small}
            disabled={disabled}
            onClick={() => pager.next(nextCursor)}
          >
            {t("next")}
          </button>
        )}
      </div>
    </div>
  )
}

/** Nhóm nút chọn một giá trị (tab lọc) có trạng thái aria-pressed. */
export function FilterPills<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: readonly { value: T; label: ReactNode }[]
  onChange: (value: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          className="h-9 rounded-full border border-[#d8ccbe] bg-[#fbf8f3] px-4 text-sm font-medium text-[#252821] transition-colors hover:bg-white aria-pressed:border-[#247456] aria-pressed:bg-[#247456] aria-pressed:text-white"
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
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
