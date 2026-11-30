import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { afterEach, expect, it, vi } from "vitest"

import { LoginForm } from "@/components/auth/login-form"

import account from "../../messages/vi/account.json"

// `lib/env` kiểm tra biến client ngay khi import (qua `lib/storefront-link`).
const { replace } = vi.hoisted(() => {
  process.env.NEXT_PUBLIC_APP_URL ??= "http://localhost:3001"
  return { replace: vi.fn() }
})

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ replace, refresh: vi.fn() }),
}))

afterEach(() => {
  vi.unstubAllGlobals()
  replace.mockReset()
})

function renderForm() {
  render(
    <NextIntlClientProvider locale="vi" messages={account}>
      <LoginForm />
    </NextIntlClientProvider>
  )
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: "seller@anha.vn" },
  })
  fireEvent.change(screen.getByLabelText("Mật khẩu"), {
    target: { value: "secret123" },
  })
  fireEvent.click(screen.getByRole("button", { name: "Đăng nhập" }))
}

it("từ chối tài khoản không phải người bán và dẫn sang trang người mua", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json(
        { code: "NOT_SELLER", message: "Không phải tài khoản người bán." },
        { status: 403 }
      )
    )
  )
  renderForm()

  const link = await screen.findByRole("link", {
    name: "Đăng nhập trang người mua",
  })
  expect(link).toHaveAttribute("href", "http://localhost:3000/login")
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Không phải tài khoản người bán."
  )
  expect(replace).not.toHaveBeenCalled()
})

it("người bán đăng nhập thành công thì về trang tổng quan", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ user: { role: "NguoiBan" } }))
  )
  renderForm()

  await waitFor(() => expect(replace).toHaveBeenCalledWith("/"))
  expect(
    screen.queryByRole("link", { name: "Đăng nhập trang người mua" })
  ).not.toBeInTheDocument()
})

// Hồi quy: khung lỗi rỗng từng hiện sẵn phía trên nút đăng nhập.
it("không hiện khung lỗi khi chưa có thông báo", () => {
  render(
    <NextIntlClientProvider locale="vi" messages={account}>
      <LoginForm />
    </NextIntlClientProvider>
  )
  expect(screen.queryByRole("alert")).not.toBeInTheDocument()
})
