"use client"

import { useSellerStoresList } from "@shared/api-client/shop"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@shared/ui/components/alert-dialog"
import { cn } from "@shared/ui/lib/utils"
import { ArrowDown, ArrowUp, Loader2, Minus } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useSearchParams } from "next/navigation"
import { useState, type ReactNode } from "react"

import { useSelectedStoreId } from "../seller/selected-store"
import { usePathname, useRouter } from "@/i18n/navigation"

import {
  resolveCurrentStore,
  type SellerAccountStoreSummary,
} from "../seller/seller-helpers"
import {
  SellerQueryError,
  SellerSelectStore,
} from "../seller/seller-query-state"
import {
  SellerPageHeader,
  SellerSkeleton,
  sellerButton,
  sellerField,
} from "../seller/seller-ui"
import {
  PERIOD_KEYS,
  formatRatio,
  percentChange,
  parsePeriodSelection,
  periodSearch,
  trendOf,
  vietnamToday,
  type FormErrorCode,
  type PeriodSelection,
} from "./growth-helpers"

/** Cửa hàng đang quản lý theo `?store=`, mặc định cửa hàng đầu tiên. */
export function useSellerStore() {
  const storeParam = useSelectedStoreId()
  const stores = useSellerStoresList()
  const store = resolveCurrentStore(stores.data?.items ?? [], storeParam)
  return { stores, store, storeId: store?.storeId }
}

/** Trang theo cửa hàng: hiển thị tải/lỗi/chưa có cửa hàng trước khi vào nội dung. */
export function StoreGate({
  title,
  children,
}: {
  title: ReactNode
  children: (store: SellerAccountStoreSummary) => ReactNode
}) {
  const { stores, store } = useSellerStore()
  if (store) return <>{children(store)}</>
  return (
    <section className="space-y-6">
      <SellerPageHeader title={title} />
      {stores.isPending && <SellerSkeleton className="h-24" />}
      {stores.isError && (
        <SellerQueryError
          error={stores.error}
          onRetry={() => stores.refetch()}
        />
      )}
      {stores.isSuccess && <SellerSelectStore />}
    </section>
  )
}

/** Kỳ thống kê đồng bộ với URL (`period`, `from`, `to`), giữ các query khác như `store`. */
export function usePeriodFromUrl() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const selection = parsePeriodSelection((name) => searchParams.get(name))
  const setSelection = (next: PeriodSelection) => {
    const query: Record<string, string> = {}
    searchParams.forEach((value, key) => {
      if (key !== "period" && key !== "from" && key !== "to") query[key] = value
    })
    router.replace(
      { pathname, query: { ...query, ...periodSearch(next) } },
      { scroll: false }
    )
  }
  return [selection, setSelection] as const
}

/** Bộ chọn kỳ: Hôm nay, 7 ngày, 30 ngày, Tùy chọn (hai ô ngày). */
export function PeriodPicker({
  value,
  onChange,
}: {
  value: PeriodSelection
  onChange: (next: PeriodSelection) => void
}) {
  const t = useTranslations("sellerGrowth.period")
  const today = vietnamToday()
  const [draft, setDraft] = useState({
    from: value.from ?? "",
    to: value.to ?? "",
  })
  const draftValid = Boolean(draft.from && draft.to && draft.from <= draft.to)

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div
        role="group"
        aria-label={t("label")}
        className="inline-flex flex-wrap gap-1 rounded-lg border border-[#d8ccbe] bg-[#fbf8f3] p-1"
      >
        {PERIOD_KEYS.map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={value.key === key}
            onClick={() =>
              onChange(
                key === "custom"
                  ? {
                      key,
                      from: draft.from || undefined,
                      to: draft.to || undefined,
                    }
                  : { key }
              )
            }
            className="rounded-md border border-transparent px-3 py-1.5 text-sm text-[#6b6863] transition-colors hover:text-[#252821] aria-pressed:border-[#65be9c] aria-pressed:bg-[#e8f3ee] aria-pressed:font-semibold aria-pressed:text-[#247456]"
          >
            {t(key)}
          </button>
        ))}
      </div>
      {value.key === "custom" && (
        <form
          method="post"
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (draftValid) onChange({ key: "custom", ...draft })
          }}
        >
          <label className="flex flex-col gap-1 text-xs text-[#6b6863]">
            {t("from")}
            <input
              type="date"
              value={draft.from}
              max={draft.to || today}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, from: event.target.value }))
              }
              className={cn(sellerField.input, "h-9 w-auto")}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-[#6b6863]">
            {t("to")}
            <input
              type="date"
              value={draft.to}
              min={draft.from || undefined}
              max={today}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, to: event.target.value }))
              }
              className={cn(sellerField.input, "h-9 w-auto")}
            />
          </label>
          <button
            type="submit"
            disabled={!draftValid}
            className={sellerButton.small}
          >
            {t("apply")}
          </button>
        </form>
      )}
    </div>
  )
}

/** Nhãn kỳ ngắn hiển thị dưới tiêu đề thẻ. */
export function usePeriodLabel(selection: PeriodSelection) {
  const t = useTranslations("sellerGrowth.period")
  if (selection.key !== "custom") return t(`${selection.key}Long`)
  return selection.from && selection.to
    ? t("range", { from: selection.from, to: selection.to })
    : t("customPending")
}

/** Mũi tên tăng/giảm so với kỳ trước. `inverse` khi tăng là xấu (vd. tỷ lệ hủy). */
export function DeltaBadge({
  change,
  label,
  inverse = false,
}: {
  change: number | null | undefined
  label: ReactNode
  inverse?: boolean
}) {
  const t = useTranslations("sellerGrowth.common")
  const trend = trendOf(change)
  if (!trend)
    return <span className="text-xs text-[#6b6863]">{t("noCompare")}</span>
  const good = trend === "flat" ? null : (trend === "up") !== inverse
  const Icon = trend === "up" ? ArrowUp : trend === "down" ? ArrowDown : Minus
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 text-xs font-semibold",
        good === null
          ? "text-[#6b6863]"
          : good
            ? "text-[#247456]"
            : "text-[#b42318]"
      )}
    >
      <Icon size={12} aria-hidden />
      {label}
    </span>
  )
}

/** Ô KPI: nhãn, giá trị, dòng phụ (so sánh kỳ trước hoặc ghi chú). */
export function KpiTile({
  label,
  value,
  footer,
  emphasis = false,
}: {
  label: ReactNode
  value: ReactNode
  footer?: ReactNode
  emphasis?: boolean
}) {
  return (
    <div className="min-w-0 rounded-lg bg-[#fbf8f3] p-4">
      <dt className="text-sm text-[#6b6863]">{label}</dt>
      <dd
        className={cn(
          "mt-1 truncate font-bold text-[#252821]",
          emphasis ? "text-2xl text-[#247456]" : "text-xl"
        )}
      >
        {value}
      </dd>
      {footer && <dd className="mt-1">{footer}</dd>}
    </div>
  )
}

export function CardLoading({ rows = 1 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy>
      {Array.from({ length: rows }, (_, index) => (
        <SellerSkeleton key={index} className="h-20" />
      ))}
    </div>
  )
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-lg bg-[#fbf8f3] px-5 py-8 text-center text-sm text-[#6b6863]">
      {children}
    </div>
  )
}

/** Thông báo lỗi field theo mã lỗi form của màn hình (hoặc message từ backend). */
export function FieldMessage({
  id,
  code,
  message,
}: {
  id: string
  code?: FormErrorCode
  message?: string
}) {
  const t = useTranslations("sellerGrowth.formErrors")
  const text = message ?? (code ? t(code) : undefined)
  if (!text) return null
  return (
    <p id={id} role="alert" className={sellerField.error}>
      {text}
    </p>
  )
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  pending,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  description: ReactNode
  confirmLabel: ReactNode
  pending?: boolean
  onConfirm: () => void
}) {
  const t = useTranslations("sellerGrowth.common")
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="bg-[#f9f6f2] text-[#252821] sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription className="text-[#6b6863]">
            {description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="rounded-full" disabled={pending}>
            {t("cancel")}
          </AlertDialogCancel>
          {/* Không tự đóng để giữ trạng thái chờ khi gọi API. */}
          <button
            type="button"
            className={cn(sellerButton.danger, "h-9")}
            disabled={pending}
            onClick={onConfirm}
          >
            {pending && (
              <Loader2 size={14} className="animate-spin" aria-hidden />
            )}
            {confirmLabel}
          </button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/** Nút trang trước/sau cho danh sách cursor. */
export function CursorPager({
  hasPrevious,
  nextCursor,
  onPrevious,
  onNext,
  busy,
}: {
  hasPrevious: boolean
  nextCursor: string | null | undefined
  onPrevious: () => void
  onNext: (cursor: string) => void
  busy?: boolean
}) {
  const t = useTranslations("sellerGrowth.common")
  if (!hasPrevious && !nextCursor) return null
  return (
    <div className="mt-4 flex justify-end gap-2">
      <button
        type="button"
        className={sellerButton.small}
        disabled={!hasPrevious || busy}
        onClick={onPrevious}
      >
        {t("previous")}
      </button>
      <button
        type="button"
        className={sellerButton.small}
        disabled={!nextCursor || busy}
        onClick={() => nextCursor && onNext(nextCursor)}
      >
        {t("next")}
      </button>
    </div>
  )
}

/** Mức thay đổi phần trăm so với kỳ trước, dạng "▲ 9,6% so kỳ trước". */
export function PercentDelta({
  current,
  previous,
  inverse = false,
}: {
  current: string | number
  previous: string | number
  inverse?: boolean
}) {
  const t = useTranslations("sellerGrowth.common")
  const locale = useLocale()
  const change = percentChange(current, previous)
  return (
    <DeltaBadge
      change={change}
      inverse={inverse}
      label={t("vsPrevious", {
        value: formatRatio(change == null ? null : Math.abs(change), locale),
      })}
    />
  )
}
