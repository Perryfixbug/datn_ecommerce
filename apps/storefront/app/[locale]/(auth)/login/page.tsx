"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useSearchParams } from "next/navigation"
import { Suspense, useState } from "react"
import { useForm } from "react-hook-form"
import { useTranslations } from "next-intl"

import { Input } from "@shared/ui/components/input"
import { getSafeNext } from "@/lib/locale-path"
import { loginSchema, type LoginInput } from "@/lib/validation/auth"
import { Link, useRouter } from "@/i18n/navigation"

function ShopLogin() {
  const t = useTranslations("auth")
  const router = useRouter()
  const params = useSearchParams()
  const [reveal, setReveal] = useState(false)
  const [message, setMessage] = useState("")
  const { register, handleSubmit, formState } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  })

  async function authenticate(values: LoginInput) {
    setMessage("")
    try {
      const response = await fetch("/api/shop-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      })
      if (!response.ok) {
        const error = await response.json()
        setMessage(error.message ?? t("signInFailed"))
        return
      }
      const { user } = await response.json()
      const next = params.get("next")
      router.replace(
        next ? getSafeNext(next) : user.role === "NguoiBan" ? "/seller" : "/"
      )
      router.refresh()
    } catch {
      setMessage(t("signInFailed"))
    }
  }

  return (
    <section>
      <h1 className="mb-6 text-center text-[32px] font-bold tracking-tight">
        Chào mừng trở lại!
      </h1>
      <form onSubmit={handleSubmit(authenticate)} className="space-y-3 text-sm">
        <label className="grid gap-1 font-semibold">
          Email
          <Input
            type="email"
            placeholder="Nhập địa chỉ email"
            className="h-12 border-[#bcb2a7] bg-transparent"
            autoComplete="email"
            {...register("email")}
          />
        </label>
        {formState.errors.email && (
          <p role="alert">{formState.errors.email.message}</p>
        )}
        <div>
          <label htmlFor="shop-password" className="font-semibold">
            Mật khẩu
          </label>
          <div className="relative mt-1">
            <Input
              id="shop-password"
              type={reveal ? "text" : "password"}
              placeholder="Nhập mật khẩu"
              className="h-12 border-[#bcb2a7] bg-transparent pr-16"
              autoComplete="current-password"
              {...register("password")}
            />
            <button
              type="button"
              aria-pressed={reveal}
              onClick={() => setReveal(!reveal)}
              className="absolute inset-y-0 right-3 font-semibold text-[#226b51]"
            >
              {reveal ? "Ẩn" : "Hiện"}
            </button>
          </div>
          {formState.errors.password && (
            <p role="alert">{formState.errors.password.message}</p>
          )}
        </div>
        {message && (
          <p className="text-[#a12520]" role="alert">
            {message}
          </p>
        )}
        <button
          disabled={formState.isSubmitting}
          className="mt-2 h-12 w-full rounded-full bg-[#65b99e] font-semibold text-[#16352b] hover:bg-[#54ac90] disabled:opacity-60"
        >
          {formState.isSubmitting ? "Đang đăng nhập…" : "Đăng nhập"}
        </button>
      </form>
      <p className="mt-5 text-center text-sm">
        Chưa có tài khoản?{" "}
        <Link
          className="font-semibold text-[#226b51]"
          href={{
            pathname: "/register",
            query: params.get("next") === "/seller" ? { role: "seller" } : {},
          }}
        >
          Đăng ký
        </Link>
      </p>
    </section>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <ShopLogin />
    </Suspense>
  )
}
