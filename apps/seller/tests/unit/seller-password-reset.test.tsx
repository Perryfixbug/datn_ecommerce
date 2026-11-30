import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { expect, it, vi } from "vitest"

import { PasswordResetForm } from "@/components/auth/password-reset-form"

import account from "../../messages/vi/account.json"
import { server } from "../mocks/server"
import { fireEvent, renderWithProviders, screen, waitFor } from "../test-utils"

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }))

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ replace, refresh: vi.fn() }),
}))

const ORIGIN = "http://localhost:3000"

// Hồi quy: đặt lại mật khẩu làm API thu hồi mọi phiên của tài khoản. Người bán
// mở trang này từ "Tài khoản" khi đang đăng nhập phải được xoá cookie phiên cũ
// trước khi về /login.
it("xoá phiên cũ rồi về trang đăng nhập sau khi đặt lại mật khẩu", async () => {
  const signOut = vi.fn()
  server.use(
    http.post(
      `${ORIGIN}/api/v1/seller/auth/password-reset`,
      () => new HttpResponse(null, { status: 204 })
    ),
    http.delete(`${ORIGIN}/api/seller-session`, () => {
      signOut()
      return new HttpResponse(null, { status: 204 })
    })
  )
  renderWithProviders(
    <NextIntlClientProvider locale="vi" messages={account}>
      <PasswordResetForm />
    </NextIntlClientProvider>
  )

  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: "seller@example.test" },
  })
  fireEvent.change(screen.getByLabelText("Mã OTP"), {
    target: { value: "123456" },
  })
  fireEvent.change(screen.getByLabelText("Mật khẩu mới"), {
    target: { value: "Moi@12345" },
  })
  fireEvent.change(screen.getByLabelText("Xác nhận mật khẩu"), {
    target: { value: "Moi@12345" },
  })
  fireEvent.click(screen.getByRole("button", { name: "Đặt lại mật khẩu" }))

  await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"))
  expect(signOut).toHaveBeenCalledOnce()
})
