"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import { useBuyerProfileChangePassword } from "@shared/api-client/shop"

import { Link } from "@/i18n/navigation"
import {
  changePasswordFormSchema,
  toChangePasswordRequest,
  type ChangePasswordFormValues,
} from "@/lib/validation/account"
import {
  FormField,
  FormMessage,
  PasswordInput,
  applyApiFieldErrors,
  linkClass,
  primaryButtonClass,
  useApiErrorText,
  useFieldErrorText,
} from "./form-controls"

const emptyValues: ChangePasswordFormValues = {
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
}

// "Đổi mật khẩu" (POST /api/v1/me/password) theo frame buyer/doi-mat-khau.
export function ChangePasswordForm() {
  const t = useTranslations("account.password")
  const fieldError = useFieldErrorText()
  const apiError = useApiErrorText()
  const [message, setMessage] = useState("")
  const change = useBuyerProfileChangePassword()
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordFormSchema),
    defaultValues: emptyValues,
  })

  async function submit(values: ChangePasswordFormValues) {
    setMessage("")
    try {
      await change.mutateAsync({ data: toChangePasswordRequest(values) })
      reset(emptyValues)
      toast.success(t("success"))
    } catch (error) {
      applyApiFieldErrors(error, setError, [
        "currentPassword",
        "newPassword",
        "confirmPassword",
      ])
      const text = apiError(error, t("failed"))
      setMessage(text)
      toast.error(text)
    }
  }

  return (
    <section className="mx-auto mt-6 w-full max-w-[472px]">
      <h1 className="mb-6 text-center text-[32px] font-bold tracking-tight text-[#252821]">
        {t("title")}
      </h1>
      <form
        method="post"
        noValidate
        onSubmit={handleSubmit(submit)}
        className="grid gap-4"
      >
        <FormField
          id="password-current"
          label={t("current")}
          error={fieldError(errors.currentPassword?.message)}
        >
          <PasswordInput
            id="password-current"
            autoComplete="current-password"
            placeholder={t("currentPlaceholder")}
            invalid={Boolean(errors.currentPassword)}
            {...register("currentPassword")}
          />
        </FormField>
        <FormField
          id="password-new"
          label={t("new")}
          error={fieldError(errors.newPassword?.message)}
        >
          <PasswordInput
            id="password-new"
            autoComplete="new-password"
            placeholder={t("newPlaceholder")}
            invalid={Boolean(errors.newPassword)}
            {...register("newPassword")}
          />
        </FormField>
        <FormField
          id="password-confirm"
          label={t("confirm")}
          error={fieldError(errors.confirmPassword?.message)}
        >
          <PasswordInput
            id="password-confirm"
            autoComplete="new-password"
            placeholder={t("confirmPlaceholder")}
            invalid={Boolean(errors.confirmPassword)}
            {...register("confirmPassword")}
          />
        </FormField>
        <FormMessage>{message}</FormMessage>
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/account/password/reset"
            className={`${linkClass} text-xs`}
          >
            {t("forgot")}
          </Link>
          <button
            type="submit"
            disabled={change.isPending}
            className={`${primaryButtonClass} h-10 px-5`}
          >
            {change.isPending ? t("submitting") : t("submit")}
          </button>
        </div>
      </form>
    </section>
  )
}
