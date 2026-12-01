import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { afterEach, expect, it, vi } from "vitest"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactElement } from "react"

import { LoginForm } from "@/components/account/login-form"

import account from "../../messages/vi/account.json"

// `lib/env` kiểm tra biến client ngay khi import (qua `lib/seller-link`).
const { replace } = vi.hoisted(() => {
  process.env.NEXT_PUBLIC_APP_URL ??= "http://localhost:3000"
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

// Cache dùng chung giữa các lần render trong file; xoá sau mỗi test.
const client = new QueryClient()
afterEach(() => client.clear())

function renderWithClient(ui: ReactElement) {
  return render(ui, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  })
}

function renderForm() {
  renderWithClient(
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

it("dẫn tài khoản người bán sang kênh người bán và không chuyển trang", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json(
        { code: "SELLER_ACCOUNT", message: "Dùng Kênh Người Bán." },
        { status: 403 }
      )
    )
  )
  renderForm()

  const link = await screen.findByRole("link", {
    name: "Đi tới Kênh Người Bán",
  })
  expect(link).toHaveAttribute("href", "http://localhost:3001/login")
  expect(screen.getByRole("alert")).toHaveTextContent("Dùng Kênh Người Bán.")
  expect(replace).not.toHaveBeenCalled()
})

it("người mua đăng nhập thành công thì về trang chủ", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ user: { role: "NguoiMua" } }))
  )
  // Hồi quy: dữ liệu của phiên trước không được còn lại sau khi đăng nhập.
  client.setQueryData(["/api/v1/me"], { name: "Tài khoản trước" })
  renderForm()

  await waitFor(() => expect(replace).toHaveBeenCalledWith("/"))
  expect(client.getQueryData(["/api/v1/me"])).toBeUndefined()
  expect(
    screen.queryByRole("link", { name: "Đi tới Kênh Người Bán" })
  ).not.toBeInTheDocument()
})

// Hồi quy: khung lỗi rỗng từng hiện sẵn phía trên nút đăng nhập.
it("không hiện khung lỗi khi chưa có thông báo", () => {
  renderWithClient(
    <NextIntlClientProvider locale="vi" messages={account}>
      <LoginForm />
    </NextIntlClientProvider>
  )
  expect(screen.queryByRole("alert")).not.toBeInTheDocument()
})
