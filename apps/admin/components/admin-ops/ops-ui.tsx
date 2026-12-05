"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useTranslations } from "next-intl"
import { useId, type ReactNode } from "react"
import { useForm } from "react-hook-form"
import { z } from "zod"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@shared/ui/components/dialog"
import { cn } from "@shared/ui/lib/utils"

import { getApiErrorKind, getInitials, type BadgeTone } from "./ops-helpers"

const TONE_CLASS: Record<BadgeTone, string> = {
  green: "bg-[#e8f3ee] text-[#247456]",
  amber: "bg-[#fbf0dc] text-[#a16207]",
  red: "bg-[#fde8e6] text-[#b42318]",
  gray: "bg-[#f3efe9] text-[#6b6863]",
}

export function OpsBadge({
  tone,
  children,
}: {
  tone: BadgeTone
  children: ReactNode
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded px-2 py-0.5 text-xs font-semibold whitespace-nowrap",
        TONE_CLASS[tone]
      )}
    >
      {children}
    </span>
  )
}

export const pillPrimary =
  "inline-flex h-11 items-center justify-center rounded-full bg-[#65be9c] px-6 text-sm font-semibold text-[#163a2d] transition hover:bg-[#58b08f] disabled:cursor-not-allowed disabled:opacity-55"
export const pillOutline =
  "inline-flex h-11 items-center justify-center rounded-full border border-[#d8ccbe] bg-white px-6 text-sm font-semibold text-[#252821] transition hover:border-[#247456] disabled:cursor-not-allowed disabled:opacity-55"
export const pillDanger =
  "inline-flex h-11 items-center justify-center rounded-full border border-[#f1b8b2] bg-white px-6 text-sm font-semibold text-[#b42318] transition hover:bg-[#fde8e6] disabled:cursor-not-allowed disabled:opacity-55"
export const chipClass =
  "inline-flex h-9 items-center gap-1.5 rounded-full border border-[#d8ccbe] bg-white px-4 text-sm font-medium text-[#252821] transition hover:border-[#247456] aria-[pressed=true]:border-[#247456] aria-[pressed=true]:bg-[#e8f3ee] aria-[pressed=true]:text-[#247456]"
export const fieldClass =
  "h-11 rounded-lg border border-[#ddd5cb] bg-white px-4 text-sm text-[#252821] placeholder:text-[#9a948c] focus:border-[#247456] focus:outline-none"
export const cardClass = "rounded-lg border border-[#ddd5cb] bg-white"

export function OpsAvatar({
  name,
  image,
  size = 36,
}: {
  name: string
  image?: string | null
  size?: number
}) {
  return image ? (
    // Ảnh gian hàng đến từ URL tùy ý của người bán nên dùng thẻ img thuần.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={image}
      alt=""
      width={size}
      height={size}
      className="shrink-0 rounded-md object-cover"
      style={{ width: size, height: size }}
    />
  ) : (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-md bg-[#efe4d6] text-xs font-semibold text-[#6b6863]"
      style={{ width: size, height: size }}
    >
      {getInitials(name)}
    </span>
  )
}

export function OpsPageHeader({
  title,
  description,
  actions,
}: {
  title: string
  description?: string
  actions?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-[36px] leading-tight font-bold text-[#252821]">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-sm text-[#6b6863]">{description}</p>
        )}
      </div>
      {actions}
    </div>
  )
}

/** Khối lỗi chung: 404 → API chưa mở, 403 → không có quyền. */
export function OpsError({
  error,
  onRetry,
}: {
  error: unknown
  onRetry?: () => void
}) {
  const t = useTranslations("adminOps.common")
  const kind = getApiErrorKind(error)
  return (
    <div
      role="alert"
      className={cn(cardClass, "flex flex-wrap items-center gap-4 p-5 text-sm")}
    >
      <span className="text-[#b42318]">{t(`loadError.${kind}`)}</span>
      {onRetry && kind !== "forbidden" && kind !== "notFound" && (
        <button type="button" className={pillOutline} onClick={onRetry}>
          {t("retry")}
        </button>
      )}
    </div>
  )
}

export function OpsLoading({ label }: { label?: string }) {
  const t = useTranslations("adminOps.common")
  return (
    <p role="status" className="p-5 text-sm text-[#6b6863]">
      {label ?? t("loading")}
    </p>
  )
}

export function CursorPager({
  summary,
  hasPrevious,
  hasNext,
  onPrevious,
  onNext,
}: {
  summary: string
  hasPrevious: boolean
  hasNext: boolean
  onPrevious: () => void
  onNext: () => void
}) {
  const t = useTranslations("adminOps.common")
  return (
    <nav
      aria-label={t("pagination")}
      className="flex flex-wrap items-center justify-between gap-3 text-sm text-[#6b6863]"
    >
      <p>{summary}</p>
      <div className="flex gap-2">
        <button
          type="button"
          className={cn(pillOutline, "h-9 px-4")}
          disabled={!hasPrevious}
          onClick={onPrevious}
        >
          {t("previous")}
        </button>
        <button
          type="button"
          className={cn(pillOutline, "h-9 px-4")}
          disabled={!hasNext}
          onClick={onNext}
        >
          {t("next")}
        </button>
      </div>
    </nav>
  )
}

/** Hộp xác nhận không cần lý do (phê duyệt, mở khóa gian hàng). */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  pending,
  onConfirm,
  onOpenChange,
}: {
  open: boolean
  title: string
  description: string
  confirmLabel: string
  pending: boolean
  onConfirm: () => void
  onOpenChange: (open: boolean) => void
}) {
  const t = useTranslations("adminOps.common")
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) onOpenChange(next)
      }}
    >
      <DialogContent className="bg-[#f9f6f2] text-[#252821] sm:max-w-md">
        <DialogTitle className="text-lg font-semibold">{title}</DialogTitle>
        <DialogDescription className="text-[#6b6863]">
          {description}
        </DialogDescription>
        <DialogFooter className="gap-2 border-[#ddd5cb] bg-[#f3efe9]">
          <button
            type="button"
            className={cn(pillOutline, "h-10")}
            disabled={pending}
            onClick={() => onOpenChange(false)}
          >
            {t("cancel")}
          </button>
          <button
            type="button"
            className={cn(pillPrimary, "h-10")}
            disabled={pending}
            onClick={onConfirm}
          >
            {pending ? t("submitting") : confirmLabel}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * Hộp xác nhận bắt buộc nhập lý do trước thao tác phá hủy (khóa, từ chối).
 * Giới hạn độ dài và mẫu lấy từ hợp đồng API được sinh.
 */
export function ReasonDialog({
  open,
  title,
  description,
  confirmLabel,
  notice,
  maxLength,
  pattern,
  pending,
  danger = true,
  onConfirm,
  onOpenChange,
}: {
  open: boolean
  title: string
  description: string
  /** Cảnh báo tác động kèm theo (ví dụ đơn bị hủy khi khóa gian hàng). */
  notice?: string
  confirmLabel: string
  maxLength: number
  pattern: RegExp
  pending: boolean
  danger?: boolean
  onConfirm: (reason: string) => void
  onOpenChange: (open: boolean) => void
}) {
  const t = useTranslations("adminOps.common")
  const fieldId = useId()
  const schema = z.object({
    reason: z
      .string()
      .trim()
      .min(1, t("reasonRequired"))
      .max(maxLength, t("reasonTooLong", { max: maxLength }))
      .regex(pattern, t("reasonRequired")),
  })
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { reason: "" },
  })
  const error = form.formState.errors.reason?.message

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return
        if (!next) form.reset()
        onOpenChange(next)
      }}
    >
      <DialogContent className="bg-[#f9f6f2] text-[#252821] sm:max-w-md">
        <DialogTitle className="text-lg font-semibold">{title}</DialogTitle>
        <DialogDescription className="text-[#6b6863]">
          {description}
        </DialogDescription>
        {notice && (
          <p
            role="note"
            className="rounded-lg border border-[#f1d9a8] bg-[#fbf0dc] px-3 py-2.5 text-sm text-[#8a5a06]"
          >
            {notice}
          </p>
        )}
        <form
          method="post"
          noValidate
          className="grid gap-4"
          onSubmit={form.handleSubmit(({ reason }) => onConfirm(reason))}
        >
          <div className="grid gap-1.5">
            <label htmlFor={fieldId} className="text-sm font-medium">
              {t("reason")} <span className="text-[#b42318]">*</span>
            </label>
            <textarea
              id={fieldId}
              rows={4}
              maxLength={maxLength}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? `${fieldId}-error` : undefined}
              className={cn(fieldClass, "h-auto py-3")}
              placeholder={t("reasonPlaceholder")}
              {...form.register("reason")}
            />
            {error && (
              <p id={`${fieldId}-error`} className="text-xs text-[#b42318]">
                {error}
              </p>
            )}
          </div>
          <DialogFooter className="gap-2 border-[#ddd5cb] bg-[#f3efe9]">
            <button
              type="button"
              className={cn(pillOutline, "h-10")}
              disabled={pending}
              onClick={() => {
                form.reset()
                onOpenChange(false)
              }}
            >
              {t("cancel")}
            </button>
            <button
              type="submit"
              className={cn(danger ? pillDanger : pillPrimary, "h-10")}
              disabled={pending}
            >
              {pending ? t("submitting") : confirmLabel}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
