import userEvent from "@testing-library/user-event"
import type { NotificationsGetNotificationQueryResult } from "@shared/api-client/admin"
import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}))

import { NotificationsCenter } from "@/components/admin-shell/notifications-center"
import messages from "@/messages/vi/adminShell.json"

import { server } from "../mocks/server"
import { renderWithProviders, screen } from "../test-utils"

type NotificationItem = NotificationsGetNotificationQueryResult

const BASE = "http://localhost:3000/api/v1/admin/notifications"

const notification = (
  overrides: Partial<NotificationItem>
): NotificationItem => ({
  id: "1",
  type: "GianHang",
  title: "Hồ sơ cửa hàng mới",
  content: "Nhà Gỗ vừa gửi hồ sơ chờ duyệt.",
  read: true,
  sentAt: "2026-11-20T02:00:00Z",
  relatedObject: null,
  target: null,
  ...overrides,
})

function mockNotifications(item: NotificationItem) {
  server.use(
    http.get(BASE, () =>
      HttpResponse.json({ items: [item], nextCursor: null, unreadCount: 0 })
    ),
    http.get(`${BASE}/:id`, () => HttpResponse.json(item))
  )
}

function renderCenter() {
  return renderWithProviders(
    <NextIntlClientProvider
      locale="vi"
      messages={messages}
      timeZone="Asia/Ho_Chi_Minh"
    >
      <NotificationsCenter />
    </NextIntlClientProvider>
  )
}

describe("NotificationsCenter", () => {
  it("thông báo hồ sơ cửa hàng mới dẫn tới trang duyệt cửa hàng", async () => {
    const user = userEvent.setup()
    mockNotifications(notification({ target: { kind: "store", id: "42" } }))
    renderCenter()

    await user.click(
      await screen.findByRole("button", { name: /Hồ sơ cửa hàng mới/ })
    )
    expect(
      await screen.findByRole("link", { name: "Mở trang duyệt cửa hàng" })
    ).toHaveAttribute("href", "/stores/42")
  })

  it("không hiện liên kết khi thông báo không có đích", async () => {
    const user = userEvent.setup()
    mockNotifications(notification({ type: "HeThong", title: "Bảo trì" }))
    renderCenter()

    await user.click(await screen.findByRole("button", { name: /Bảo trì/ }))
    expect(
      await screen.findByRole("heading", { name: "Bảo trì" })
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("link", { name: "Mở trang duyệt cửa hàng" })
    ).not.toBeInTheDocument()
  })
})
