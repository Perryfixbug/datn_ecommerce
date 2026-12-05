"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import {
  useSellerAuthRecover,
  useSellerAuthReset,
} from "@shared/api-client/shop"
import { cn } from "@shared/ui/lib/utils"

import { Link, useRouter } from "@/i18n/navigation"
import {
  resetFormSchema,
  toRecoveryRequest,
  toResetRequest,
  type ResetFormValues,
} from "@/lib/validation/seller-auth"
import {
  FormField,
  FormMessage,
  PasswordInput,
  TextInput,
  applyApiFieldErrors,
  linkClass,
  primaryButtonClass,
  useApiErrorText,
  useFieldErrorText,
} from "./form-controls"

// Quên mật khẩu người bán bằng OTP: "Gửi mã OTP" gọi
// /api/v1/seller/auth/password-recovery với email, sau đó gửi email + OTP + mật
// khẩu mới tới /api/v1/seller/auth/password-reset.
export function PasswordResetForm({
  lockedEmail,
}: {
  /** Email của tài khoản đang đăng nhập (trang trong khu Tài khoản), chỉ đọc. */
  lockedEmail?: string
} = {}) {
  const t = useTranslations("account")
  const fieldError = useFieldErrorText()
  const apiError = useApiErrorText()
  const router = useRouter()
  const [message, setMessage] = useState("")
  const [otpSent, setOtpSent] = useState(false)
  const recover = useSellerAuthRecover()
  const reset = useSellerAuthReset()
  const {
    register,
    handleSubmit,
    trigger,
    getValues,
    setError,
    formState: { errors },
  } = useForm<ResetFormValues>({
    resolver: zodResolver(resetFormSchema),
    defaultValues: {
      email: lockedEmail ?? "",
      otp: "",
      newPassword: "",
      confirmPassword: "",
    },
  })

  async function sendOtp() {
    setMessage("")
    if (!(await trigger("email"))) return
    try {
      await recover.mutateAsync({
        data: toRecoveryRequest({ email: getValues("email") }),
      })
      setOtpSent(true)
      toast.success(t("forgot.otpSent"))
    } catch (error) {
      applyApiFieldErrors(error, setError, ["email"])
      const text = apiError(error)
      setMessage(text)
      toast.error(text)
    }
  }

  async function submit(values: ResetFormValues) {
    setMessage("")
    try {
      await reset.mutateAsync({ data: toResetRequest(values) })
    } catch (error) {
      applyApiFieldErrors(error, setError, [
        "email",
        "otp",
        "newPassword",
        "confirmPassword",
      ])
      const text = apiError(error, t("forgot.failed"))
      setMessage(text)
      toast.error(text)
      return
    }
    // API thu hồi mọi phiên của tài khoản vừa đặt lại; người bán có thể mở trang
    // này từ "Tài khoản" khi đang đăng nhập, nên xoá cookie phiên cũ trước khi
    // về trang đăng nhập. Lỗi ở bước này không làm việc đặt lại thất bại.
    await fetch("/api/seller-session", { method: "DELETE" }).catch(
      () => undefined
    )
    toast.success(t("forgot.success"))
    router.replace("/login")
    router.refresh()
  }

  return (
    <form
      method="post"
      noValidate
      onSubmit={handleSubmit(submit)}
      className="grid gap-4"
    >
      <FormField
        id="reset-email"
        label={t("forgot.email")}
        error={fieldError(errors.email?.message)}
      >
        <TextInput
          id="reset-email"
          type="email"
          autoComplete="email"
          readOnly={Boolean(lockedEmail)}
          className={lockedEmail ? "bg-[#f3efe9] text-[#6b6863]" : undefined}
          placeholder={t("forgot.emailPlaceholder")}
          invalid={Boolean(errors.email)}
          {...register("email")}
        />
      </FormField>
      <FormField
        id="reset-otp"
        label={t("forgot.otp")}
        error={fieldError(errors.otp?.message)}
      >
        <div className="flex items-center gap-3">
          <TextInput
            id="reset-otp"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder={t("forgot.otpPlaceholder")}
            invalid={Boolean(errors.otp)}
            {...register("otp")}
          />
          <button
            type="button"
            onClick={sendOtp}
            disabled={recover.isPending}
            className="shrink-0 text-xs font-semibold text-[#247456] hover:underline disabled:opacity-60"
          >
            {recover.isPending
              ? t("forgot.sendingOtp")
              : otpSent
                ? t("forgot.resendOtp")
                : t("forgot.sendOtp")}
          </button>
        </div>
      </FormField>
      <FormField
        id="reset-new"
        label={t("forgot.newPassword")}
        error={fieldError(errors.newPassword?.message)}
      >
        <PasswordInput
          id="reset-new"
          autoComplete="new-password"
          placeholder={t("forgot.newPasswordPlaceholder")}
          invalid={Boolean(errors.newPassword)}
          {...register("newPassword")}
        />
      </FormField>
      <FormField
        id="reset-confirm"
        label={t("forgot.confirmPassword")}
        error={fieldError(errors.confirmPassword?.message)}
      >
        <PasswordInput
          id="reset-confirm"
          autoComplete="new-password"
          placeholder={t("forgot.confirmPasswordPlaceholder")}
          invalid={Boolean(errors.confirmPassword)}
          {...register("confirmPassword")}
        />
      </FormField>
      <FormMessage>{message}</FormMessage>
      <button
        type="submit"
        disabled={reset.isPending}
        className={cn(primaryButtonClass, "mt-1 w-full")}
      >
        {reset.isPending ? t("forgot.submitting") : t("forgot.submit")}
      </button>
      {!lockedEmail && (
        <Link
          href="/login"
          className={cn(linkClass, "mt-1 text-center text-xs")}
        >
          ‹ {t("common.backToLogin")}
        </Link>
      )}
    </form>
  )
}
