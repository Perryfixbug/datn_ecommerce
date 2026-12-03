"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useTranslations } from "next-intl"
import { useSearchParams } from "next/navigation"
import { useMemo, useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useForm } from "react-hook-form"

import { Link, useRouter } from "@/i18n/navigation"
import { getSafeNext } from "@/lib/locale-path"

import {
  AuthField,
  PasswordField,
  PrimaryPillButton,
  useAuthMessages,
} from "./auth-fields"
import { createLoginSchema, type LoginValues } from "./auth-schemas"

export function LoginForm() {
  const t = useTranslations("adminShell.login")
  const router = useRouter()
  const queryClient = useQueryClient()
  const params = useSearchParams()
  const messages = useAuthMessages()
  const schema = useMemo(() => createLoginSchema(messages), [messages])
  const [failure, setFailure] = useState("")
  const { register, handleSubmit, formState } = useForm<LoginValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  })

  async function authenticate(values: LoginValues) {
    setFailure("")
    try {
      // Giữ luồng hiện có: route handler cùng origin đổi thông tin đăng nhập
      // lấy cookie phiên và chặn tài khoản không phải nhân viên sàn.
      const response = await fetch("/api/admin-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      })
      if (!response.ok) {
        const body: { message?: string } | null = await response
          .json()
          .catch(() => null)
        setFailure(body?.message ?? t("failed"))
        return
      }
      // Phiên mới: bỏ cache của phiên trước để không hiện dữ liệu cũ.
      queryClient.clear()
      router.replace(getSafeNext(params.get("next")))
      router.refresh()
    } catch {
      setFailure(t("failed"))
    }
  }

  return (
    <section>
      <h1 className="text-center text-[32px] leading-tight font-bold tracking-tight">
        {t("title")}
      </h1>
      <p className="mt-2 mb-6 text-center text-sm">{t("subtitle")}</p>
      <form
        method="post"
        noValidate
        onSubmit={handleSubmit(authenticate)}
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
        <PasswordField
          label={t("password")}
          placeholder={t("passwordPlaceholder")}
          autoComplete="current-password"
          error={formState.errors.password?.message}
          {...register("password")}
        />
        {failure && (
          <p
            role="alert"
            className="rounded-md bg-[#fde8e6] px-3 py-2 text-sm text-[#b42318]"
          >
            {failure}
          </p>
        )}
        <PrimaryPillButton
          type="submit"
          disabled={formState.isSubmitting}
          className="mt-1"
        >
          {formState.isSubmitting ? t("submitting") : t("submit")}
        </PrimaryPillButton>
      </form>
      <p className="mt-6 text-center">
        <Link
          href="/forgot-password"
          className="text-xs font-semibold text-[#247456] hover:underline"
        >
          {t("forgotPassword")}
        </Link>
      </p>
    </section>
  )
}
