"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import {
  useBuyerAccountRequestPasswordRecovery,
  useBuyerAccountResetPassword,
} from "@shared/api-client/shop"
import { cn } from "@shared/ui/lib/utils"

import { Link, useRouter } from "@/i18n/navigation"
import {
  resetFormSchema,
  toRecoveryRequest,
  toResetRequest,
  type ResetFormValues,
} from "@/lib/validation/account"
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

type Href = Parameters<ReturnType<typeof useRouter>["replace"]>[0]

// Quên mật khẩu bằng OTP: "Gửi mã OTP" gọi password-recovery với email, sau đó
// gửi email + OTP + mật khẩu mới tới password-reset. Dùng cho trang công khai
// (/forgot-password) và trang đặt lại trong tài khoản. Quên mật khẩu người bán
// nằm ở apps/seller.
export function PasswordResetForm({
  lockedEmail,
  emailLabel,
  split = false,
  successHref,
  afterReset,
  backHref,
  backLabel,
}: {
  /** Email đã liên kết (trong tài khoản) — hiển thị chỉ đọc. */
  lockedEmail?: string
  emailLabel?: string
  /** Bố cục hai cột như frame "Đặt lại mật khẩu trong tài khoản". */
  split?: boolean
  successHref: Href
  /** Chạy sau khi đặt lại thành công, trước khi chuyển trang. */
  afterReset?: () => Promise<void>
  backHref: Href
  backLabel: string
}) {
  const t = useTranslations("account.forgot")
  const fieldError = useFieldErrorText()
  const apiError = useApiErrorText()
  const router = useRouter()
  const [message, setMessage] = useState("")
  const [otpSent, setOtpSent] = useState(false)
  const recover = useBuyerAccountRequestPasswordRecovery()
  const reset = useBuyerAccountResetPassword()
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
      toast.success(t("otpSent"))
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
      const text = apiError(error, t("failed"))
      setMessage(text)
      toast.error(text)
      return
    }
    // Mật khẩu đã đổi: lỗi ở bước dọn phiên không được báo là đặt lại thất bại.
    await afterReset?.().catch(() => undefined)
    toast.success(t("success"))
    router.replace(successHref)
    router.refresh()
  }

  const emailField = (
    <FormField
      id="reset-email"
      label={emailLabel ?? t("email")}
      error={fieldError(errors.email?.message)}
    >
      <TextInput
        id="reset-email"
        type="email"
        autoComplete="email"
        readOnly={Boolean(lockedEmail)}
        className={lockedEmail ? "bg-[#f3efe9] text-[#6b6863]" : undefined}
        placeholder={t("emailPlaceholder")}
        invalid={Boolean(errors.email)}
        {...register("email")}
      />
    </FormField>
  )
  const otpField = (
    <FormField
      id="reset-otp"
      label={t("otp")}
      error={fieldError(errors.otp?.message)}
    >
      <div className="flex items-center gap-3">
        <TextInput
          id="reset-otp"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder={t("otpPlaceholder")}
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
            ? t("sendingOtp")
            : otpSent
              ? t("resendOtp")
              : t("sendOtp")}
        </button>
      </div>
    </FormField>
  )
  const passwordFields = (
    <>
      <FormField
        id="reset-new"
        label={t("newPassword")}
        error={fieldError(errors.newPassword?.message)}
      >
        <PasswordInput
          id="reset-new"
          autoComplete="new-password"
          placeholder={t("newPasswordPlaceholder")}
          invalid={Boolean(errors.newPassword)}
          {...register("newPassword")}
        />
      </FormField>
      <FormField
        id="reset-confirm"
        label={t("confirmPassword")}
        error={fieldError(errors.confirmPassword?.message)}
      >
        <PasswordInput
          id="reset-confirm"
          autoComplete="new-password"
          placeholder={t("confirmPasswordPlaceholder")}
          invalid={Boolean(errors.confirmPassword)}
          {...register("confirmPassword")}
        />
      </FormField>
    </>
  )

  return (
    <form
      method="post"
      noValidate
      onSubmit={handleSubmit(submit)}
      className="grid gap-4"
    >
      <div
        className={cn(
          "grid gap-4",
          split && "md:grid-flow-col md:grid-cols-2 md:grid-rows-2 md:gap-x-5"
        )}
      >
        {emailField}
        {otpField}
        {passwordFields}
      </div>
      <FormMessage>{message}</FormMessage>
      <button
        type="submit"
        disabled={reset.isPending}
        className={cn(
          primaryButtonClass,
          "mt-1 w-full",
          split && "mx-auto max-w-[416px]"
        )}
      >
        {reset.isPending ? t("submitting") : t("submit")}
      </button>
      <Link
        href={backHref}
        className={cn(linkClass, "mt-1 text-center text-xs")}
      >
        ‹ {backLabel}
      </Link>
    </form>
  )
}
