import type { ReactNode } from "react"
import { cn } from "@shared/ui/lib/utils"

import type { SellerTone } from "./seller-helpers"
import { StoreFilter } from "./store-filter"

// Các khối giao diện dùng chung của kênh người bán theo token Figma
// (nền thẻ #f3efe9, ô bên trong #fbf8f3, nút chính #65be9c).

export const sellerButton = {
  primary:
    "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#65be9c] px-5 text-sm font-semibold text-[#163a2d] transition-colors hover:bg-[#58b08f] disabled:cursor-not-allowed disabled:opacity-60",
  outline:
    "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full border border-[#d8ccbe] bg-[#fbf8f3] px-5 text-sm font-semibold text-[#252821] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-60",
  small:
    "inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-full border border-[#d8ccbe] bg-[#fbf8f3] px-4 text-sm font-medium text-[#252821] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-60",
  danger:
    "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full border border-[#f1b8b1] bg-[#fbf8f3] px-5 text-sm font-semibold text-[#b42318] transition-colors hover:bg-[#fde8e6] disabled:cursor-not-allowed disabled:opacity-60",
}

export const sellerField = {
  label: "text-sm font-semibold text-[#252821]",
  input:
    "h-11 w-full rounded-lg border border-[#d8ccbe] bg-[#fbf8f3] px-3 text-sm text-[#252821] outline-none placeholder:text-[#9a948c] focus-visible:border-[#247456] focus-visible:ring-2 focus-visible:ring-[#247456]/20 disabled:cursor-not-allowed disabled:text-[#6b6863] aria-invalid:border-[#b42318]",
  textarea:
    "min-h-24 w-full rounded-lg border border-[#d8ccbe] bg-[#fbf8f3] px-3 py-2.5 text-sm text-[#252821] outline-none placeholder:text-[#9a948c] focus-visible:border-[#247456] focus-visible:ring-2 focus-visible:ring-[#247456]/20 aria-invalid:border-[#b42318]",
  error: "text-xs text-[#b42318]",
  hint: "text-xs text-[#6b6863]",
}

const toneClasses: Record<SellerTone, string> = {
  green: "bg-[#e8f3ee] text-[#247456]",
  amber: "bg-[#fbf0dc] text-[#a16207]",
  red: "bg-[#fde8e6] text-[#b42318]",
  neutral: "bg-[#ece6dd] text-[#6b6863]",
}

export function SellerBadge({
  tone,
  children,
  className,
}: {
  tone: SellerTone
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded px-2 py-0.5 text-xs font-semibold whitespace-nowrap",
        toneClasses[tone],
        className
      )}
    >
      {children}
    </span>
  )
}

export function SellerPageHeader({
  title,
  description,
  actions,
  storeFilter = false,
}: {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  /** Trang theo cửa hàng: hiện ô chọn cửa hàng ở đầu trang để đổi tại chỗ. */
  storeFilter?: boolean
}) {
  if (storeFilter)
    actions = (
      <>
        <StoreFilter />
        {actions}
      </>
    )
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-3xl font-bold tracking-tight text-[#252821] md:text-4xl">
          {title}
        </h1>
        {description && (
          <p className="mt-1.5 text-sm text-[#6b6863]">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </div>
  )
}

export function SellerCard({
  title,
  description,
  action,
  children,
  className,
  as: Tag = "section",
}: {
  title?: ReactNode
  description?: ReactNode
  action?: ReactNode
  children?: ReactNode
  className?: string
  as?: "section" | "div" | "article" | "li"
}) {
  return (
    <Tag className={cn("rounded-lg bg-[#f3efe9] p-5 md:p-6", className)}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            {title && (
              <h2 className="text-lg font-semibold text-[#252821]">{title}</h2>
            )}
            {description && (
              <p className="mt-0.5 text-sm text-[#6b6863]">{description}</p>
            )}
          </div>
          {action}
        </div>
      )}
      {children}
    </Tag>
  )
}

/** Thông báo trạng thái tải/rỗng/lỗi trong khung thẻ. */
export function SellerNotice({
  tone = "neutral",
  children,
  action,
  role = "status",
}: {
  tone?: SellerTone
  children: ReactNode
  action?: ReactNode
  role?: "status" | "alert"
}) {
  return (
    <div
      role={role}
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 rounded-lg px-4 py-3 text-sm",
        tone === "neutral" ? "bg-[#f3efe9] text-[#6b6863]" : toneClasses[tone]
      )}
    >
      <span>{children}</span>
      {action}
    </div>
  )
}

export function SellerSkeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn("animate-pulse rounded-lg bg-[#ece6dd]", className)}
    />
  )
}

/** Ô số liệu: khi chưa có API hiển thị "—" kèm ghi chú thay vì số giả. */
export function SellerMetric({
  label,
  value,
  note,
}: {
  label: ReactNode
  value?: ReactNode
  note?: ReactNode
}) {
  return (
    <div className="rounded-lg bg-[#fbf8f3] p-4">
      <dt className="text-sm text-[#6b6863]">{label}</dt>
      <dd className="mt-1 text-2xl font-bold text-[#252821]">
        {value ?? <span className="text-[#b5ada3]">—</span>}
      </dd>
      {note && <dd className="mt-1 text-xs text-[#6b6863]">{note}</dd>}
    </div>
  )
}
