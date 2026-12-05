"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { ChevronLeft } from "lucide-react"
import { useTranslations } from "next-intl"
import { useMemo, useState } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"

import { Link } from "@/i18n/navigation"

import {
  AuthField,
  PasswordField,
  PrimaryPillButton,
  useAuthMessages,
} from "./auth-fields"
import { createRecoverySchema, type RecoveryValues } from "./auth-schemas"

/**
 * Màn hình quên mật khẩu cho nhân viên sàn. Hợp đồng admin hiện chưa có
 * endpoint gửi OTP/đặt lại mật khẩu cho nhân viên (`/auth/password-*` chỉ phục
 * vụ người mua/người bán), nên mọi thao tác chỉ kiểm tra đầu vào rồi báo
 * "API nghiệp vụ chưa được mở" thay vì giả lập thành công.
 */
export function ForgotPasswordForm() {
  const t = useTranslations("adminShell.forgot")
  const states = useTranslations("adminShell.states")
  const messages = useAuthMessages()
  const schema = useMemo(() => createRecoverySchema(messages), [messages])
  const [unavailable, setUnavailable] = useState(false)
  const { register, handleSubmit, trigger, formState } =
    useForm<RecoveryValues>({
      resolver: zodResolver(schema),
      defaultValues: {
        email: "",
        otp: "",
        newPassword: "",
        confirmPassword: "",
      },
    })

  function reportUnavailable() {
    setUnavailable(true)
    toast.error(states("notOpen"))
  }

  async function sendOtp() {
    if (await trigger("email")) reportUnavailable()
  }

  return (
    <section>
      <h1 className="text-center text-[32px] leading-tight font-bold tracking-tight">
        {t("title")}
      </h1>
      <p className="mt-3 mb-4 text-xs text-[#6b6863]">{t("subtitle")}</p>
      <form
        method="post"
        noValidate
        onSubmit={handleSubmit(reportUnavailable)}
        className="grid gap-4"
      >
        <AuthField
          label={t("email")}
          type="email"
          placeholder={t("emailPlaceholder")}
          autoComplete="email"
          error={formState.errors.email?.message}
          {...register("email")}
        />
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3">
          <AuthField
            label={t("otp")}
            inputMode="numeric"
            maxLength={6}
            placeholder={t("otpPlaceholder")}
            autoComplete="one-time-code"
            error={formState.errors.otp?.message}
            {...register("otp")}
          />
          <button
            type="button"
            onClick={sendOtp}
            className="mt-[22px] h-12 text-xs font-semibold whitespace-nowrap text-[#247456] hover:underline"
          >
            {t("sendOtp")}
          </button>
        </div>
        <PasswordField
          label={t("newPassword")}
          placeholder={t("newPasswordPlaceholder")}
          autoComplete="new-password"
          error={formState.errors.newPassword?.message}
          {...register("newPassword")}
        />
        <PasswordField
          label={t("confirmPassword")}
          placeholder={t("confirmPasswordPlaceholder")}
          autoComplete="new-password"
          error={formState.errors.confirmPassword?.message}
          {...register("confirmPassword")}
        />
        {unavailable && (
          <p
            role="alert"
            className="rounded-md bg-[#fbf0dc] px-3 py-2 text-sm text-[#a16207]"
          >
            {t("unavailable")}
          </p>
        )}
        <PrimaryPillButton
          type="submit"
          disabled={formState.isSubmitting}
          className="mt-1"
        >
          {t("submit")}
        </PrimaryPillButton>
      </form>
      <p className="mt-5 text-center">
        <Link
          href="/login"
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#247456] hover:underline"
        >
          <ChevronLeft aria-hidden size={14} />
          {t("backToLogin")}
        </Link>
      </p>
    </section>
  )
}
