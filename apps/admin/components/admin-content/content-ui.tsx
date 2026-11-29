"use client"

import type { ReactNode } from "react"
import { useTranslations } from "next-intl"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@shared/ui/components/alert-dialog"
import { Switch } from "@shared/ui/components/switch"
import { cn } from "@shared/ui/lib/utils"

import { apiErrorKind, readApiError } from "./api-error"

// Lớp kiểu dùng lại theo token Figma của khu vực nội dung.
export const ui = {
  card: "rounded-lg border border-[#ddd5cb] bg-[#f3efe9]",
  tile: "rounded-lg border border-[#ddd5cb] bg-[#fbf8f3]",
  input:
    "h-11 w-full rounded-lg border border-[#d8ccbe] bg-white px-3 text-sm text-[#252821] outline-none placeholder:text-[#9a948b] focus-visible:border-[#247456] focus-visible:ring-2 focus-visible:ring-[#247456]/20 aria-invalid:border-[#b42318] disabled:opacity-60",
  label: "grid gap-1.5 text-xs font-semibold text-[#252821]",
  muted: "text-[#6b6863]",
  primary:
    "inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-[#65be9c] px-5 text-sm font-semibold text-[#163a2d] transition-colors hover:bg-[#58b08f] disabled:cursor-not-allowed disabled:opacity-60",
  outline:
    "inline-flex h-11 items-center justify-center gap-1.5 rounded-full border border-[#d8ccbe] bg-white px-5 text-sm font-semibold text-[#252821] transition-colors hover:bg-[#fbf8f3] disabled:cursor-not-allowed disabled:opacity-60",
  outlineSm:
    "inline-flex h-9 items-center justify-center gap-1 rounded-full border border-[#d8ccbe] bg-white px-4 text-xs font-semibold text-[#252821] transition-colors hover:bg-[#fbf8f3] disabled:cursor-not-allowed disabled:opacity-60",
  danger:
    "inline-flex h-11 items-center justify-center rounded-full border border-[#f1c4bf] bg-white px-5 text-sm font-semibold text-[#b42318] transition-colors hover:bg-[#fde8e6] disabled:cursor-not-allowed disabled:opacity-60",
  linkAction:
    "text-xs font-semibold text-[#247456] hover:underline disabled:opacity-50",
  linkDanger:
    "text-xs font-semibold text-[#b42318] hover:underline disabled:opacity-50",
  fieldError: "text-xs text-[#b42318]",
  tableHead:
    "bg-[#fbf8f3] text-left text-[11px] font-semibold tracking-wide text-[#6b6863] uppercase",
}

export type BadgeTone = "green" | "amber" | "red" | "gray"

const badgeTones: Record<BadgeTone, string> = {
  green: "bg-[#e8f3ee] text-[#247456]",
  amber: "bg-[#fbf0dc] text-[#a16207]",
  red: "bg-[#fde8e6] text-[#b42318]",
  gray: "bg-[#f3efe9] text-[#6b6863]",
}

export function StatusBadge({
  tone,
  children,
}: {
  tone: BadgeTone
  children: ReactNode
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-1 text-[11px] font-semibold whitespace-nowrap",
        badgeTones[tone]
      )}
    >
      {children}
    </span>
  )
}

export function ToggleSwitch(
  props: React.ComponentProps<typeof Switch> & { label: string }
) {
  const { label, className, ...rest } = props
  return (
    <Switch
      aria-label={label}
      className={cn(
        "data-[size=default]:h-5 data-[size=default]:w-9 data-checked:bg-[#65be9c] data-unchecked:bg-[#ddd5cb]",
        className
      )}
      {...rest}
    />
  )
}

/** Ánh xạ lỗi API sang câu thông báo theo ngôn ngữ giao diện. */
export function useApiErrorMessage() {
  const t = useTranslations("adminContent.errors")
  return (error: unknown, fallback?: string) => {
    const info = readApiError(error)
    const kind = apiErrorKind(info)
    if (kind === "notFound" && info.code !== "NOT_FOUND") return t("notOpened")
    if (kind === "forbidden") return t("forbidden")
    if (kind === "network") return t("network")
    return info.message ?? fallback ?? t(kind)
  }
}

export function LoadingState({ label }: { label?: string }) {
  const t = useTranslations("adminContent.common")
  return (
    <div
      role="status"
      className={cn(ui.tile, "grid gap-2 p-5")}
      aria-label={label ?? t("loading")}
    >
      {[0, 1, 2, 3].map((index) => (
        <div
          key={index}
          className="h-9 animate-pulse rounded-md bg-[#efe8de]"
          style={{ opacity: 1 - index * 0.18 }}
        />
      ))}
      <span className="sr-only">{label ?? t("loading")}</span>
    </div>
  )
}

/** Trạng thái lỗi tải dữ liệu: 404 → API chưa mở, 403 → không có quyền. */
export function ErrorState({
  error,
  onRetry,
}: {
  error: unknown
  onRetry?: () => void
}) {
  const t = useTranslations("adminContent")
  const info = readApiError(error)
  const kind = apiErrorKind(info)
  const title =
    kind === "notFound"
      ? t("errors.notOpened")
      : kind === "forbidden"
        ? t("errors.forbidden")
        : t("errors.loadFailed")
  return (
    <div
      role="alert"
      className="grid justify-items-start gap-3 rounded-lg border border-[#f1c4bf] bg-[#fde8e6] p-5 text-sm text-[#7a1d14]"
    >
      <p className="font-semibold">{title}</p>
      {kind !== "forbidden" && info.message && kind !== "notFound" && (
        <p>{info.message}</p>
      )}
      {kind === "notFound" && info.message && (
        <p className="text-xs">{info.message}</p>
      )}
      {onRetry && kind !== "forbidden" && (
        <button type="button" className={ui.outlineSm} onClick={onRetry}>
          {t("common.retry")}
        </button>
      )}
    </div>
  )
}

export function EmptyState({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children?: ReactNode
}) {
  return (
    <div className="grid justify-items-center gap-2 rounded-lg border border-dashed border-[#d8ccbe] bg-[#fbf8f3] px-5 py-8 text-center">
      <p className="text-sm font-semibold text-[#252821]">{title}</p>
      {description && <p className={cn(ui.muted, "text-xs")}>{description}</p>}
      {children}
    </div>
  )
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  pending,
  destructive,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: ReactNode
  confirmLabel: string
  pending?: boolean
  destructive?: boolean
  onConfirm: () => void
}) {
  const t = useTranslations("adminContent.common")
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) onOpenChange(next)
      }}
    >
      <AlertDialogContent className="bg-white text-[#252821]">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-base font-semibold">
            {title}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-sm text-[#6b6863]">
            {description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="bg-[#fbf8f3]">
          <AlertDialogCancel
            disabled={pending}
            className="rounded-full border-[#d8ccbe]"
          >
            {t("cancel")}
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            className={cn(
              "rounded-full",
              destructive
                ? "bg-[#b42318] text-white hover:bg-[#9a1e14]"
                : "bg-[#65be9c] text-[#163a2d] hover:bg-[#58b08f]"
            )}
            onClick={(event) => {
              // Giữ hộp thoại mở tới khi mutation kết thúc.
              event.preventDefault()
              onConfirm()
            }}
          >
            {pending ? t("processing") : confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
