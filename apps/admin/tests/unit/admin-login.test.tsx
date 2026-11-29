import { render, screen, waitFor, cleanup } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { afterEach, expect, it, vi } from "vitest"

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
function renderLogin() {
  return render(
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
  renderLogin()
  const user = userEvent.setup()
  await user.type(screen.getByLabelText("Email"), "staff@example.com")
  await user.type(screen.getByLabelText("Mật khẩu"), "password123")
  await user.click(screen.getByRole("button", { name: "Đăng nhập" }))
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/stores"))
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
