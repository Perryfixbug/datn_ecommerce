"use client"

import { cn } from "@shared/ui/lib/utils"
import { ChevronLeft, Loader2 } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import type { ReactNode } from "react"

import { sellerHref } from "@/components/seller/seller-helpers"
import { SellerBadge, sellerButton } from "@/components/seller/seller-ui"
import { Link } from "@/i18n/navigation"

import {
  formatDateTime,
  orderStatusTone,
  returnStatusTone,
  type OrderEvent,
  type ReturnStatus,
  type ShopOrderStatus,
} from "./order-helpers"

export function OrderStatusBadge({ status }: { status: ShopOrderStatus }) {
  const t = useTranslations("sellerOrders.status")
  return <SellerBadge tone={orderStatusTone(status)}>{t(status)}</SellerBadge>
}

export function ReturnStatusBadge({ status }: { status: ReturnStatus }) {
  const t = useTranslations("sellerOrders.returnStatus")
  return <SellerBadge tone={returnStatusTone(status)}>{t(status)}</SellerBadge>
}

export function LoadingCard() {
  const t = useTranslations("sellerOrders.common")
  return (
    <div
      role="status"
      className="flex items-center gap-2 rounded-lg bg-[#f3efe9] p-5 text-sm text-[#6b6863]"
    >
      <Loader2 className="size-4 animate-spin" aria-hidden />
      {t("loading")}
    </div>
  )
}

export function BackLink({
  path,
  storeId,
  query,
  children,
}: {
  path: string
  storeId: string
  query?: Record<string, string>
  children: ReactNode
}) {
  const href = sellerHref(path, storeId)
  return (
    <Link
      href={query ? { ...href, query: { ...href.query, ...query } } : href}
      className="inline-flex items-center gap-1 text-sm font-semibold text-[#247456] hover:underline"
    >
      <ChevronLeft className="size-4" aria-hidden />
      {children}
    </Link>
  )
}

/** Tab lọc trạng thái dạng nút; giá trị undefined là "Tất cả". */
export function StatusTabs<T extends string>({
  label,
  allLabel,
  values,
  current,
  renderLabel,
  count,
  onSelect,
}: {
  label: string
  allLabel: string
  values: readonly T[]
  current: T | undefined
  renderLabel: (value: T) => string
  count?: number
  onSelect: (value: T | undefined) => void
}) {
  const items: (T | undefined)[] = [undefined, ...values]
  return (
    <nav aria-label={label} className="flex flex-wrap gap-2">
      {items.map((value) => {
        const active = value === current
        return (
          <button
            key={value ?? "all"}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(value)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition",
              active
                ? "border-[#247456] bg-[#e8f3ee] text-[#247456]"
                : "border-[#d8ccbe] bg-[#fbf8f3] text-[#252821] hover:bg-white"
            )}
          >
            {value ? renderLabel(value) : allLabel}
            {active && count !== undefined && (
              <span className="text-xs text-[#6b6863]">{count}</span>
            )}
          </button>
        )
      })}
    </nav>
  )
}

/** Phân trang cursor: nút về trang trước dùng ngăn xếp cursor trong phiên. */
export function CursorPager({
  summary,
  canGoBack,
  backIsFirst,
  nextCursor,
  disabled,
  onBack,
  onNext,
}: {
  summary: ReactNode
  canGoBack: boolean
  backIsFirst: boolean
  nextCursor: string | null
  disabled: boolean
  onBack: () => void
  onNext: (cursor: string) => void
}) {
  const t = useTranslations("sellerOrders.common")
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-[#6b6863]">{summary}</p>
      <div className="flex gap-2">
        {canGoBack && (
          <button
            type="button"
            className={sellerButton.small}
            disabled={disabled}
            onClick={onBack}
          >
            {backIsFirst ? t("first") : t("previous")}
          </button>
        )}
        {nextCursor && (
          <button
            type="button"
            className={sellerButton.small}
            disabled={disabled}
            onClick={() => onNext(nextCursor)}
          >
            {t("next")}
          </button>
        )}
      </div>
    </div>
  )
}

/** Danh sách cặp nhãn/giá trị. */
export function InfoList({
  rows,
}: {
  rows: { label: ReactNode; value: ReactNode; key: string }[]
}) {
  return (
    <dl className="grid gap-3 text-sm">
      {rows.map((row) => (
        <div
          key={row.key}
          className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] gap-3"
        >
          <dt className="text-[#6b6863]">{row.label}</dt>
          <dd className="font-medium break-words text-[#252821]">
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

export function Timeline({ events }: { events: readonly OrderEvent[] }) {
  const t = useTranslations("sellerOrders")
  const locale = useLocale()
  if (events.length === 0)
    return <p className="text-sm text-[#6b6863]">{t("detail.timelineEmpty")}</p>
  return (
    <ol className="space-y-4 border-l border-[#d8ccbe] pl-5">
      {events.map((event) => (
        <li key={event.eventId} className="relative">
          <span
            aria-hidden
            className="absolute top-1.5 -left-[25px] size-2.5 rounded-full bg-[#65be9c] ring-4 ring-[#f3efe9]"
          />
          <p className="text-sm font-semibold text-[#252821]">{event.title}</p>
          {event.description && (
            <p className="text-sm text-[#6b6863]">{event.description}</p>
          )}
          <p className="mt-0.5 text-xs text-[#8a847c]">
            {t(`actor.${event.actor}`)} ·{" "}
            <time dateTime={event.occurredAt}>
              {formatDateTime(event.occurredAt, locale)}
            </time>
          </p>
        </li>
      ))}
    </ol>
  )
}

export function ProductThumb({
  src,
  alt,
}: {
  src: string | null
  alt: string
}) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- URL ảnh do người bán nhập, chưa qua next/image loader
    <img
      src={src}
      alt={alt}
      className="size-11 shrink-0 rounded-md bg-[#ece6dd] object-cover"
    />
  ) : (
    <span aria-hidden className="size-11 shrink-0 rounded-md bg-[#ece6dd]" />
  )
}
