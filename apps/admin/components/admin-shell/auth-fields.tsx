"use client"

import { Input } from "@shared/ui/components/input"
import { useTranslations } from "next-intl"
import {
  useId,
  useMemo,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react"

import { PASSWORD_MIN } from "./auth-schemas"

const INPUT_CLASS =
  "h-12 rounded-md border-[#bcb2a7] bg-transparent text-sm placeholder:text-[#8a857e] aria-invalid:border-[#b42318]"

/** Ô nhập có nhãn, lỗi field và phần tử phụ bên phải (nút Hiện/Gửi mã). */
export function AuthField({
  label,
  error,
  trailing,
  inputClassName = "",
  ...input
}: ComponentProps<typeof Input> & {
  label: string
  error?: string
  trailing?: ReactNode
  inputClassName?: string
}) {
  const id = useId()
  const errorId = `${id}-error`
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-xs font-semibold">
        {label}
      </label>
      <div className="relative">
        <Input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={`${INPUT_CLASS} ${inputClassName}`}
          {...input}
        />
        {trailing}
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-xs text-[#b42318]">
          {error}
        </p>
      )}
    </div>
  )
}

/** Ô mật khẩu có nút Hiện/Ẩn như thiết kế. */
export function PasswordField(
  props: Omit<ComponentProps<typeof AuthField>, "type" | "trailing">
) {
  const t = useTranslations("adminShell.auth")
  const [reveal, setReveal] = useState(false)
  return (
    <AuthField
      {...props}
      type={reveal ? "text" : "password"}
      inputClassName="pr-16"
      trailing={
        <button
          type="button"
          aria-pressed={reveal}
          aria-label={reveal ? t("hidePassword") : t("showPassword")}
          onClick={() => setReveal((value) => !value)}
          className="absolute inset-y-0 right-3 text-xs font-semibold text-[#247456]"
        >
          {reveal ? t("hide") : t("show")}
        </button>
      }
    />
  )
}

export function PrimaryPillButton({
  children,
  className = "",
  ...props
}: ComponentProps<"button">) {
  return (
    <button
      {...props}
      className={`${className} h-11 w-full rounded-full bg-[#65be9c] text-sm font-semibold text-[#163a2d] transition-colors hover:bg-[#56b08e] focus-visible:ring-2 focus-visible:ring-[#247456] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60`}
    >
      {children}
    </button>
  )
}

export function useAuthMessages() {
  const t = useTranslations("adminShell.auth.errors")
  return useMemo(
    () => ({
      emailRequired: t("emailRequired"),
      emailInvalid: t("emailInvalid"),
      passwordRequired: t("passwordRequired"),
      otpInvalid: t("otpInvalid"),
      passwordMin: t("passwordMin", { min: PASSWORD_MIN }),
      passwordMismatch: t("passwordMismatch"),
    }),
    [t]
  )
}
