"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useSearchParams } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"
import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useForm } from "react-hook-form"

import { Link, useRouter } from "@/i18n/navigation"
import { getSafeNext } from "@/lib/locale-path"
import { storefrontHref } from "@/lib/storefront-link"
import {
  loginFormSchema,
  type LoginFormValues,
} from "@/lib/validation/seller-auth"
import {
  FormField,
  FormMessage,
  PasswordInput,
  TextInput,
  linkClass,
  primaryButtonClass,
  useFieldErrorText,
} from "./form-controls"

function readBody(body: unknown) {
  if (!body || typeof body !== "object") return {}
  const { message, code } = body as { message?: unknown; code?: unknown }
  return {
    message: typeof message === "string" ? message : undefined,
    code: typeof code === "string" ? code : undefined,
  }
}

// Đăng nhập qua route handler `/api/seller-session`: chỉ tài khoản NguoiBan được
// đặt cookie phiên `anha-seller.*`; tài khoản khác nhận 403 kèm liên kết sang
// trang đăng nhập người mua.
export function LoginForm() {
  const t = useTranslations("account.login")
  const locale = useLocale()
  const fieldError = useFieldErrorText()
  const router = useRouter()
  const queryClient = useQueryClient()
  const next = useSearchParams().get("next")
  const [message, setMessage] = useState("")
  const [notSeller, setNotSeller] = useState(false)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: { email: "", password: "" },
  })

  async function authenticate(values: LoginFormValues) {
    setMessage("")
    setNotSeller(false)
    try {
      const response = await fetch("/api/seller-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: values.email,
          password: values.password,
        }),
      })
      if (!response.ok) {
        const body = readBody(await response.json().catch(() => null))
        setNotSeller(body.code === "NOT_SELLER")
        setMessage(body.message ?? t("failed"))
        return
      }
      // Phiên mới: bỏ cache của phiên trước để không hiện cửa hàng/dữ liệu cũ.
      queryClient.clear()
      router.replace(getSafeNext(next))
      router.refresh()
    } catch {
      setMessage(t("failed"))
    }
  }

  return (
    <>
      <form
        method="post"
        noValidate
        onSubmit={handleSubmit(authenticate)}
        className="grid gap-4"
      >
        <FormField
          id="login-email"
          label={t("email")}
          error={fieldError(errors.email?.message)}
        >
          <TextInput
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder={t("emailPlaceholder")}
            invalid={Boolean(errors.email)}
            {...register("email")}
          />
        </FormField>
        <FormField
          id="login-password"
          label={t("password")}
          error={fieldError(errors.password?.message)}
        >
          <PasswordInput
            id="login-password"
            autoComplete="current-password"
            placeholder={t("passwordPlaceholder")}
            invalid={Boolean(errors.password)}
            {...register("password")}
          />
        </FormField>
        <Link
          className={`${linkClass} -mt-1 justify-self-end text-xs`}
          href="/forgot-password"
        >
          {t("forgot")}
        </Link>
        {/* Chỉ hiện khung lỗi khi thật sự có thông báo: children dạng mảng
            luôn truthy nên FormMessage không tự ẩn được. */}
        {(message || notSeller) && (
          <FormMessage>
            {message}
            {notSeller && (
              <>
                {" "}
                <a
                  className={linkClass}
                  href={storefrontHref("/login", locale)}
                >
                  {t("buyerLogin")}
                </a>
              </>
            )}
          </FormMessage>
        )}
        <button
          type="submit"
          disabled={isSubmitting}
          className={`${primaryButtonClass} mt-1 w-full`}
        >
          {isSubmitting ? t("submitting") : t("submit")}
        </button>
      </form>
      <p className="mt-5 text-center text-sm text-[#252821]">
        {t("noAccount")}{" "}
        <Link className={linkClass} href="/register">
          {t("register")}
        </Link>
      </p>
    </>
  )
}
