"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import { useSellerAuthRegister } from "@shared/api-client/shop"

import { Link, useRouter } from "@/i18n/navigation"
import {
  registerFormSchema,
  toRegisterRequest,
  type RegisterFormValues,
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

// Đăng ký người bán (POST /api/v1/seller/auth/register) với email, số điện
// thoại, mật khẩu; thành công thì chuyển về trang đăng nhập kênh người bán.
export function RegisterForm() {
  const t = useTranslations("account.register")
  const fieldError = useFieldErrorText()
  const apiError = useApiErrorText()
  const router = useRouter()
  const [message, setMessage] = useState("")
  const mutation = useSellerAuthRegister()
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: { email: "", phone: "", password: "", confirmPassword: "" },
  })

  async function submit(values: RegisterFormValues) {
    setMessage("")
    try {
      await mutation.mutateAsync({ data: toRegisterRequest(values) })
      toast.success(t("success"))
      router.replace("/login")
    } catch (error) {
      applyApiFieldErrors(error, setError, ["email", "phone", "password"])
      const text = apiError(error, t("failed"))
      setMessage(text)
      toast.error(text)
    }
  }

  return (
    <>
      <form
        method="post"
        noValidate
        onSubmit={handleSubmit(submit)}
        className="grid gap-4"
      >
        <FormField
          id="register-email"
          label={t("email")}
          error={fieldError(errors.email?.message)}
        >
          <TextInput
            id="register-email"
            type="email"
            autoComplete="email"
            placeholder={t("emailPlaceholder")}
            invalid={Boolean(errors.email)}
            {...register("email")}
          />
        </FormField>
        <FormField
          id="register-phone"
          label={t("phone")}
          error={fieldError(errors.phone?.message)}
        >
          <TextInput
            id="register-phone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel"
            placeholder={t("phonePlaceholder")}
            invalid={Boolean(errors.phone)}
            {...register("phone")}
          />
        </FormField>
        <FormField
          id="register-password"
          label={t("password")}
          error={fieldError(errors.password?.message)}
        >
          <PasswordInput
            id="register-password"
            autoComplete="new-password"
            placeholder={t("passwordPlaceholder")}
            invalid={Boolean(errors.password)}
            {...register("password")}
          />
        </FormField>
        <FormField
          id="register-confirm"
          label={t("confirmPassword")}
          error={fieldError(errors.confirmPassword?.message)}
        >
          <PasswordInput
            id="register-confirm"
            autoComplete="new-password"
            placeholder={t("confirmPasswordPlaceholder")}
            invalid={Boolean(errors.confirmPassword)}
            {...register("confirmPassword")}
          />
        </FormField>
        <FormMessage>{message}</FormMessage>
        <button
          type="submit"
          disabled={mutation.isPending}
          className={`${primaryButtonClass} mt-1 w-full`}
        >
          {mutation.isPending ? t("submitting") : t("submit")}
        </button>
      </form>
      <p className="mt-5 text-center text-sm text-[#252821]">
        {t("haveAccount")}{" "}
        <Link className={linkClass} href="/login">
          {t("login")}
        </Link>
      </p>
    </>
  )
}
