import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { expect, it, vi } from "vitest"

import { AccountPasswordReset } from "@/components/account/account-password-reset"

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

// Hồi quy: đặt lại mật khẩu khi đang đăng nhập làm API thu hồi mọi phiên. Trang
// phải xoá cookie phiên rồi về /login, không quay lại /account/profile bằng
// phiên đã chết (trước đây làm header ném SessionExpiredError → trang lỗi).
it("đăng xuất phiên cũ rồi về trang đăng nhập sau khi đặt lại mật khẩu", async () => {
  const signOut = vi.fn()
  server.use(
    http.get(`${ORIGIN}/api/v1/me`, () =>
      HttpResponse.json({
        id: "2",
        name: "Người mua demo",
        email: "buyer@example.test",
        phone: "0900000123",
      })
    ),
    http.post(
      `${ORIGIN}/api/v1/auth/password-reset`,
      () => new HttpResponse(null, { status: 204 })
    ),
    http.delete(`${ORIGIN}/api/shop-session`, () => {
      signOut()
      return new HttpResponse(null, { status: 204 })
    })
  )
  renderWithProviders(
    <NextIntlClientProvider locale="vi" messages={account}>
      <AccountPasswordReset />
    </NextIntlClientProvider>
  )

  fireEvent.change(await screen.findByLabelText("Mã OTP"), {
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
