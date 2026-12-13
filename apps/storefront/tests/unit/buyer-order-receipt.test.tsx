import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { expect, it, vi } from "vitest"

import { BuyerOrders } from "@/components/anha-buyer-orders"

import commerce from "../../messages/vi/commerce.json"
import engage from "../../messages/vi/engage.json"
import { server } from "../mocks/server"
import {
  fireEvent,
  renderWithProviders,
  screen,
  waitFor,
  within,
} from "../test-utils"

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}))

const API = "http://localhost:3000/api/v1"

function summary(id: string, status: string, returnStatus: string | null) {
  return {
    orderId: id,
    storeId: "34",
    storeName: `Shop ${id}`,
    orderCode: `DH${id}`,
    storeOrderCode: `DR${id}`,
    placedAt: "2026-11-29T01:00:00Z",
    status,
    paymentMethod: "COD",
    paymentStatus: "Cho",
    total: "100000",
    items: [],
    latestEvent: null,
    returnStatus,
  }
}

// Hồi quy QA "người dùng chưa có lựa chọn đã nhận hàng": đơn DaGiao chưa có phiếu
// hoàn hiện nút Đã nhận hàng ngay trên danh sách và gọi C-041 sau khi xác nhận.
it("shows the received action on delivered orders in the list and confirms it", async () => {
  const items = [
    summary("12", "DaGiao", null),
    summary("13", "DaGiao", "ChoNguoiBan"),
    summary("14", "DangGiao", null),
  ]
  const posts: string[] = []
  server.use(
    http.get(`${API}/orders`, () =>
      HttpResponse.json({ items, nextCursor: null, total: items.length })
    ),
    http.post(`${API}/orders/12/stores/34/receipt`, ({ request }) => {
      posts.push(request.url)
      items[0] = summary("12", "DaNhan", null)
      return HttpResponse.json({ ...items[0], availableActions: [] })
    })
  )
  renderWithProviders(
    <NextIntlClientProvider
      locale="vi"
      messages={{ ...commerce, ...engage }}
      timeZone="Asia/Ho_Chi_Minh"
    >
      <BuyerOrders />
    </NextIntlClientProvider>
  )

  const buttons = await screen.findAllByRole("button", {
    name: "Đã nhận hàng",
  })
  // Chỉ đơn 12: đơn đang hoàn hàng hoặc đang giao không có thao tác này.
  expect(buttons).toHaveLength(1)
  const card = buttons[0]!.closest("article")!
  expect(within(card).getByText("Shop 12", { selector: "h2" })).toBeVisible()

  fireEvent.click(buttons[0]!)
  const dialog = await screen.findByRole("dialog")
  expect(posts).toHaveLength(0)
  fireEvent.click(within(dialog).getByRole("button", { name: "Xác nhận" }))
  await waitFor(() =>
    expect(posts).toEqual([`${API}/orders/12/stores/34/receipt`])
  )
  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: "Đã nhận hàng" })
    ).not.toBeInTheDocument()
  )
})
