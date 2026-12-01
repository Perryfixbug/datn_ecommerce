"use client"

import { useTranslations } from "next-intl"
import { useState, type ComponentProps, type ReactNode } from "react"
import type { FieldValues, Path, UseFormSetError } from "react-hook-form"
import { cn } from "@shared/ui/lib/utils"

import { readAccountApiError } from "@/lib/validation/account-api-error"

// Thành phần form dùng chung cho các màn hình tài khoản theo token Figma:
// viền #d8ccbe, nhãn đậm #252821, nút chính hình viên thuốc #65be9c.

export const accountInputClass =
  "h-11 w-full min-w-0 rounded-md border border-[#d8ccbe] bg-[#fbf8f3] px-3 text-sm text-[#252821] outline-none transition-colors placeholder:text-[#8f8a83] focus-visible:border-[#247456] focus-visible:ring-2 focus-visible:ring-[#65be9c]/40 disabled:cursor-not-allowed disabled:bg-[#f3efe9] disabled:text-[#6b6863] aria-invalid:border-[#b42318] aria-invalid:ring-[#b42318]/20"

export const primaryButtonClass =
  "inline-flex h-11 items-center justify-center rounded-full bg-[#65be9c] px-6 text-sm font-semibold text-[#163a2d] transition-colors hover:bg-[#54ad8b] disabled:cursor-not-allowed disabled:opacity-60"

export const outlineButtonClass =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-[#d8ccbe] bg-[#fbf8f3] px-4 text-sm font-semibold text-[#247456] transition-colors hover:bg-[#f3efe9] disabled:cursor-not-allowed disabled:opacity-60"

export const linkClass = "font-semibold text-[#247456] hover:underline"

/** Dịch lỗi trường: khóa từ schema form, hoặc chuỗi backend giữ nguyên. */
export function useFieldErrorText() {
  const t = useTranslations("account.errors")
  return (message: string | undefined) => {
    if (!message) return undefined
    return t.has(message) ? t(message) : message
  }
}

/** Dịch lỗi gọi API theo trạng thái HTTP; lỗi 4xx dùng thông báo backend. */
export function useApiErrorText() {
  const t = useTranslations("account.api")
  return (error: unknown, fallback?: string) => {
    const info = readAccountApiError(error)
    if (info.kind === "request") return info.message ?? fallback ?? t("request")
    return t(info.kind)
  }
}

/** Gắn lỗi theo trường do backend trả về vào form (chỉ các trường đã biết). */
export function applyApiFieldErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly Path<T>[]
) {
  const info = readAccountApiError(error)
  let applied = false
  for (const field of fields) {
    const message = info.fields[field]
    if (message) {
      setError(field, { type: "server", message })
      applied = true
    }
  }
  return applied
}

export function FormField({
  id,
  label,
  error,
  hint,
  children,
  className,
}: {
  id: string
  label: ReactNode
  error?: string
  hint?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-semibold text-[#252821]">
        {label}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-[#6b6863]">{hint}</p>}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-xs text-[#b42318]">
          {error}
        </p>
      )}
    </div>
  )
}

export function TextInput({
  className,
  invalid,
  id,
  ...props
}: ComponentProps<"input"> & { invalid?: boolean }) {
  return (
    <input
      id={id}
      aria-invalid={invalid || undefined}
      aria-describedby={invalid && id ? `${id}-error` : undefined}
      className={cn(accountInputClass, className)}
      {...props}
    />
  )
}

/** Ô mật khẩu có nút "Hiện/Ẩn" bên trong như Figma. */
export function PasswordInput({
  className,
  ...props
}: Omit<ComponentProps<typeof TextInput>, "type">) {
  const t = useTranslations("account.common")
  const [revealed, setRevealed] = useState(false)
  return (
    <div className="relative">
      <TextInput
        type={revealed ? "text" : "password"}
        className={cn("pr-16", className)}
        {...props}
      />
      <button
        type="button"
        aria-pressed={revealed}
        aria-label={revealed ? t("hidePassword") : t("showPassword")}
        onClick={() => setRevealed((value) => !value)}
        className="absolute inset-y-0 right-3 text-xs font-semibold text-[#247456]"
      >
        {revealed ? t("hide") : t("show")}
      </button>
    </div>
  )
}

export function FormMessage({ children }: { children?: ReactNode }) {
  if (!children) return null
  return (
    <p
      role="alert"
      className="rounded-md bg-[#b42318]/8 px-3 py-2 text-sm text-[#b42318]"
    >
      {children}
    </p>
  )
}
