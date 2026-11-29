"use client"

import { Suspense, useState, type FormEvent } from "react"
import { useSearchParams } from "next/navigation"
import { Input } from "@shared/ui/components/input"
import { Link, useRouter } from "@/i18n/navigation"
import { writeShop } from "@/lib/shop-preview-contract"

function PasswordField({
  name,
  label,
  placeholder,
}: {
  name: string
  label: string
  placeholder: string
}) {
  const [revealed, setRevealed] = useState(false)
  return (
    <div className="grid gap-1">
      <label htmlFor={name} className="font-semibold">
        {label}
      </label>
      <div className="relative">
        <Input
          id={name}
          name={name}
          required
          type={revealed ? "text" : "password"}
          placeholder={placeholder}
          autoComplete="new-password"
          className="h-12 border-[#bcb2a7] bg-transparent pr-16"
        />
        <button
          type="button"
          aria-pressed={revealed}
          onClick={() => setRevealed(!revealed)}
          className="absolute inset-y-0 right-3 font-semibold text-[#226b51]"
        >
          {revealed ? "Ẩn" : "Hiện"}
        </button>
      </div>
    </div>
  )
}

function RegisterForm() {
  const router = useRouter()
  const seller = useSearchParams().get("role") === "seller"
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const login = { pathname: "/login", query: seller ? { next: "/seller" } : {} }

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError("")
    const data = new FormData(event.currentTarget)
    const password = String(data.get("password"))
    if (password !== data.get("confirmPassword")) {
      setError("Mật khẩu xác nhận chưa khớp.")
      return
    }

    setPending(true)
    try {
      await writeShop(
        seller ? "/seller/auth/register" : "/auth/register",
        "POST",
        {
          email: String(data.get("email")).trim(),
          phone: String(data.get("phone")).trim(),
          password,
        }
      )
      router.replace(login)
    } catch (error) {
      setError(error instanceof Error ? error.message : "Không thể đăng ký.")
    } finally {
      setPending(false)
    }
  }

  return (
    <section>
      <h1 className="mb-6 text-center text-[32px] font-bold tracking-tight">
        {seller ? "Tạo tài khoản người bán" : "Tạo tài khoản"}
      </h1>
      <form onSubmit={register} className="space-y-3 text-sm">
        <label className="grid gap-1 font-semibold">
          Email
          <Input
            required
            name="email"
            type="email"
            autoComplete="email"
            placeholder="Nhập địa chỉ email"
            className="h-12 border-[#bcb2a7] bg-transparent"
          />
        </label>
        <label className="grid gap-1 font-semibold">
          Số điện thoại
          <Input
            required
            name="phone"
            type="tel"
            autoComplete="tel"
            placeholder="Nhập số điện thoại"
            className="h-12 border-[#bcb2a7] bg-transparent"
          />
        </label>
        <PasswordField
          name="password"
          label="Mật khẩu"
          placeholder="Tạo mật khẩu"
        />
        <PasswordField
          name="confirmPassword"
          label="Xác nhận mật khẩu"
          placeholder="Nhập lại mật khẩu"
        />
        {error && (
          <p role="alert" className="text-[#a12520]">
            {error}
          </p>
        )}
        <button
          disabled={pending}
          className="mt-2 h-12 w-full rounded-full bg-[#65b99e] font-semibold text-[#16352b] disabled:opacity-60"
        >
          {pending ? "Đang đăng ký…" : "Đăng ký"}
        </button>
      </form>
      <p className="mt-5 text-center text-sm">
        Đã có tài khoản?{" "}
        <Link className="font-semibold text-[#226b51]" href={login}>
          Đăng nhập
        </Link>
      </p>
    </section>
  )
}

export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <RegisterForm />
    </Suspense>
  )
}
