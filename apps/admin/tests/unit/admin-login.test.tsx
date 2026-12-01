import { render, screen, waitFor, cleanup } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { afterEach, expect, it, vi } from "vitest"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactElement } from "react"

import messages from "@/messages/vi/adminShell.json"

const { replace, refresh } = vi.hoisted(() => ({
  replace: vi.fn(),
  refresh: vi.fn(),
}))
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams("next=/stores"),
}))
vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ replace, refresh }),
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}))
import LoginPage from "@/app/[locale]/(auth)/login/page"

// Trang đăng nhập dùng LoginForm với thông điệp thật của adminShell.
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

function renderLogin() {
  return renderWithClient(
    <NextIntlClientProvider locale="vi" messages={messages}>
      <LoginPage />
    </NextIntlClientProvider>
  )
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it("submits credentials to Admin session and navigates after success", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValue(Response.json({ user: { role: "NhanVien" } }))
  vi.stubGlobal("fetch", fetch)
  // Hồi quy: dữ liệu của phiên trước không được còn lại sau khi đăng nhập.
  client.setQueryData(["/api/v1/admin/notifications"], { unreadCount: 9 })
  renderLogin()
  const user = userEvent.setup()
  await user.type(screen.getByLabelText("Email"), "staff@example.com")
  await user.type(screen.getByLabelText("Mật khẩu"), "password123")
  await user.click(screen.getByRole("button", { name: "Đăng nhập" }))
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/stores"))
  expect(client.getQueryData(["/api/v1/admin/notifications"])).toBeUndefined()
  expect(refresh).toHaveBeenCalled()
  expect(fetch).toHaveBeenCalledWith(
    "/api/admin-session",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({
        email: "staff@example.com",
        password: "password123",
      }),
    })
  )
})

it("displays login rejection without navigating", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        Response.json({ message: "Sai thông tin đăng nhập" }, { status: 401 })
      )
  )
  renderLogin()
  const user = userEvent.setup()
  await user.type(screen.getByLabelText("Email"), "staff@example.com")
  await user.type(screen.getByLabelText("Mật khẩu"), "password123")
  await user.click(screen.getByRole("button", { name: "Đăng nhập" }))
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Sai thông tin đăng nhập"
  )
  expect(replace).not.toHaveBeenCalled()
})
