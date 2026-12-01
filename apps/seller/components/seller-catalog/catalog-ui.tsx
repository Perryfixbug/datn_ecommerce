"use client"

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
import { ChevronLeft, Loader2 } from "lucide-react"
import { useTranslations } from "next-intl"
import type { ComponentProps, ReactNode } from "react"
import { toast } from "sonner"

import { SellerSelectStore } from "@/components/seller/seller-query-state"
import { Link } from "@/i18n/navigation"

import { getApiError, type BadgeTone } from "./catalog-format"

// Thành phần giao diện nhỏ theo token thiết kế kênh người bán (Figma).

export const ui = {
  pageTitle: "text-3xl font-bold tracking-tight text-[#252821] md:text-4xl",
  card: "rounded-lg bg-[#f3efe9] p-5 md:p-6",
  tile: "rounded-lg bg-[#fbf8f3]",
  label: "text-sm font-semibold text-[#252821]",
  muted: "text-sm text-[#6b6863]",
  input:
    "h-11 w-full rounded-lg border border-[#d8ccbe] bg-white px-3 text-sm text-[#252821] outline-none placeholder:text-[#9a948c] focus-visible:border-[#247456] focus-visible:ring-2 focus-visible:ring-[#247456]/20 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-[#b42318]",
  textarea:
    "min-h-28 w-full rounded-lg border border-[#d8ccbe] bg-white px-3 py-2.5 text-sm text-[#252821] outline-none placeholder:text-[#9a948c] focus-visible:border-[#247456] focus-visible:ring-2 focus-visible:ring-[#247456]/20 aria-invalid:border-[#b42318]",
  primary:
    "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#65be9c] px-5 text-sm font-semibold text-[#163a2d] transition hover:bg-[#58b18f] focus-visible:ring-2 focus-visible:ring-[#247456]/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60",
  outline:
    "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full border border-[#d8ccbe] bg-transparent px-5 text-sm font-semibold text-[#252821] transition hover:bg-[#fbf8f3] focus-visible:ring-2 focus-visible:ring-[#247456]/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60",
  danger:
    "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full border border-[#f1b8b1] bg-transparent px-5 text-sm font-semibold text-[#b42318] transition hover:bg-[#fde8e6] focus-visible:ring-2 focus-visible:ring-[#b42318]/30 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60",
  small:
    "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#d8ccbe] px-3.5 text-xs font-semibold text-[#252821] transition hover:bg-[#fbf8f3] disabled:cursor-not-allowed disabled:opacity-60",
  link: "text-sm font-semibold text-[#247456] hover:underline disabled:opacity-60",
  dangerLink:
    "text-sm font-semibold text-[#b42318] hover:underline disabled:opacity-60",
  iconButton:
    "inline-flex size-8 items-center justify-center rounded-full text-[#6b6863] transition hover:bg-[#fbf8f3] hover:text-[#247456] disabled:opacity-60",
  th: "px-4 py-3 text-left text-xs font-semibold tracking-wide whitespace-nowrap text-[#6b6863] uppercase",
  td: "px-4 py-3 align-middle text-sm",
}

const toneClass: Record<BadgeTone, string> = {
  green: "bg-[#e8f3ee] text-[#247456]",
  amber: "bg-[#fbf0dc] text-[#a16207]",
  red: "bg-[#fde8e6] text-[#b42318]",
  gray: "bg-[#fbf8f3] text-[#6b6863]",
}

export function Badge({
  tone,
  children,
}: {
  tone: BadgeTone
  children: ReactNode
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap",
        toneClass[tone]
      )}
    >
      {children}
    </span>
  )
}

export function Card({
  title,
  description,
  action,
  children,
  className,
  ...props
}: Omit<ComponentProps<"section">, "title"> & {
  title?: ReactNode
  description?: ReactNode
  action?: ReactNode
}) {
  return (
    <section className={cn(ui.card, className)} {...props}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            {title && (
              <h2 className="text-lg font-semibold text-[#252821]">{title}</h2>
            )}
            {description && <p className={ui.muted}>{description}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function BackLink({
  href,
  children,
}: {
  href: string
  children: ReactNode
}) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1 text-sm font-semibold text-[#247456] hover:underline"
    >
      <ChevronLeft className="size-4" aria-hidden />
      {children}
    </Link>
  )
}

export function FieldError({ id, message }: { id?: string; message?: string }) {
  const t = useTranslations("sellerCatalog.errors")
  if (!message) return null
  const known = t.has(message as never)
  return (
    <p id={id} role="alert" className="text-xs font-medium text-[#b42318]">
      {known ? t(message as never) : message}
    </p>
  )
}

export function Spinner({ className }: { className?: string }) {
  return (
    <Loader2 className={cn("size-4 animate-spin", className)} aria-hidden />
  )
}

export function LoadingPanel() {
  const t = useTranslations("sellerCatalog.common")
  return (
    <div
      role="status"
      className={cn(ui.card, "flex items-center gap-2 text-sm text-[#6b6863]")}
    >
      <Spinner />
      {t("loading")}
    </div>
  )
}

export function EmptyPanel({
  title,
  description,
  action,
}: {
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className={cn(ui.tile, "space-y-2 px-6 py-10 text-center")}>
      <p className="font-semibold text-[#252821]">{title}</p>
      {description && <p className={ui.muted}>{description}</p>}
      {action && <div className="pt-2">{action}</div>}
    </div>
  )
}

/** Lỗi tải dữ liệu: 404 nghĩa là API nghiệp vụ chưa được mở. */
export function ErrorPanel({
  error,
  onRetry,
}: {
  error: unknown
  onRetry?: () => void
}) {
  const t = useTranslations("sellerCatalog.common")
  const info = getApiError(error)
  const message =
    info.status === 404
      ? t("unavailable")
      : info.status === 403
        ? t("forbidden")
        : (info.message ?? t("loadError"))
  return (
    <div
      role="alert"
      className={cn(
        ui.card,
        "flex flex-wrap items-center justify-between gap-3 text-sm"
      )}
    >
      <span className="text-[#b42318]">{message}</span>
      {onRetry && info.status !== 404 && (
        <button type="button" className={ui.small} onClick={onRetry}>
          {t("retry")}
        </button>
      )}
    </div>
  )
}

/** Thiếu hoặc sai `?store=`: yêu cầu chọn cửa hàng trước. */
/**
 * URL chưa có `?store=`: trang danh sách (`auto`) tự dùng cửa hàng đang hiện
 * trên header; trang tạo/sửa/chi tiết chỉ hiện ô chọn cửa hàng tại chỗ.
 */
export function StoreRequired({
  title,
  auto = false,
}: {
  title: string
  auto?: boolean
}) {
  return (
    <section className="space-y-6">
      <h1 className={ui.pageTitle}>{title}</h1>
      <SellerSelectStore auto={auto} />
    </section>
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
  const t = useTranslations("sellerCatalog.common")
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
          {/* Nút xác nhận không tự đóng hộp thoại để giữ trạng thái chờ khi gọi API. */}
          <button
            type="button"
            className={cn(ui.danger, "h-9")}
            disabled={pending}
            onClick={onConfirm}
          >
            {pending && <Spinner />}
            {confirmLabel}
          </button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/** Toast lỗi mutation: ưu tiên thông báo nghiệp vụ từ API, nếu không dùng mặc định. */
export function notifyError(
  error: unknown,
  fallback: string,
  unavailable: string
) {
  const info = getApiError(error)
  toast.error(
    info.status === 404 && !info.message
      ? unavailable
      : (info.message ?? fallback)
  )
  return info
}

/** Giữ `?store=` trong mọi liên kết nội bộ của khu vực sản phẩm/danh mục. */
export function storeHref(
  pathname: string,
  storeId: string,
  extra?: Record<string, string>
) {
  const params = new URLSearchParams({ store: storeId, ...extra })
  return `${pathname}?${params}`
}

/** Ảnh xem trước từ URL người bán nhập (API chỉ nhận URL, chưa có upload). */
export function ImagePreview({
  src,
  alt,
  className,
}: {
  src: string | null | undefined
  alt: string
  className?: string
}) {
  const initial = alt.trim().charAt(0).toUpperCase() || "?"
  return (
    <span
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-[#e9e1d6] text-sm font-semibold text-[#6b6863]",
        className
      )}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- URL do người bán nhập, không qua bộ tối ưu ảnh.
        <img
          src={src}
          alt={alt}
          className="size-full object-cover"
          loading="lazy"
        />
      ) : (
        <span aria-hidden>{initial}</span>
      )}
    </span>
  )
}
