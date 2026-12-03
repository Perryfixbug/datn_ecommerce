"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useSearchParams } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"
import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useForm } from "react-hook-form"

import { Link, useRouter } from "@/i18n/navigation"
import { getSafeNext } from "@/lib/locale-path"
import { sellerAppHref } from "@/lib/seller-link"
import { useCheckoutStore } from "@/lib/stores/checkout-store"
import { loginFormSchema, type LoginFormValues } from "@/lib/validation/account"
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

// Đăng nhập người mua qua route handler `/api/shop-session` (đặt cookie phiên
// httpOnly). Tài khoản người bán nhận 403 `SELLER_ACCOUNT` và được dẫn sang
// apps/seller. API đăng nhập chỉ nhận email nên ô đầu tiên là Email, khác nhãn
// Figma "Email hoặc số điện thoại".
export function LoginForm() {
  const t = useTranslations("account.login")
  const locale = useLocale()
  const fieldError = useFieldErrorText()
  const router = useRouter()
  const queryClient = useQueryClient()
  const params = useSearchParams()
  const next = params.get("next")
  const [message, setMessage] = useState("")
  const [sellerAccount, setSellerAccount] = useState(false)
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
    setSellerAccount(false)
    try {
      const response = await fetch("/api/shop-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: values.email,
          password: values.password,
        }),
      })
      if (!response.ok) {
        const body = readBody(await response.json().catch(() => null))
        setSellerAccount(body.code === "SELLER_ACCOUNT")
        setMessage(body.message ?? t("failed"))
        return
      }
      // Phiên mới: bỏ cache của phiên/khách trước để không hiện dữ liệu cũ.
      queryClient.clear()
      useCheckoutStore.getState().clearSource()
      router.replace(next ? getSafeNext(next) : "/")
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
        {/* Chỉ hiện khung lỗi khi thật sự có thông báo: children dạng mảng
            luôn truthy nên FormMessage không tự ẩn được. */}
        {(message || sellerAccount) && (
          <FormMessage>
            {message}
            {sellerAccount && (
              <>
                {" "}
                <a className={linkClass} href={sellerAppHref("/login", locale)}>
                  {t("sellerLogin")}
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
      <div className="mt-5 grid gap-4 text-center text-sm text-[#252821]">
        <Link className={`${linkClass} text-xs`} href="/forgot-password">
          {t("forgot")}
        </Link>
        <p>
          {t("noAccount")}{" "}
          <Link className={linkClass} href="/register">
            {t("register")}
          </Link>
        </p>
      </div>
    </>
  )
}
