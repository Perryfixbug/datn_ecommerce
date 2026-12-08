import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { expect, it, vi } from "vitest"

import { ProfileOverview } from "@/components/account/profile-overview"

import account from "../../messages/vi/account.json"
import commerce from "../../messages/vi/commerce.json"
import { server } from "../mocks/server"
import { renderWithProviders, screen, within } from "../test-utils"

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}))

const API = "http://localhost:3000/api/v1"

// Tổng số đơn theo trạng thái mà API trả về cho từng ô thống kê.
const TOTALS: Record<string, number> = {
  all: 3,
  DangGiao: 1,
  ChoXacNhan: 1,
  DaNhan: 1,
}

const recentOrder = {
  orderId: "500",
  storeId: "10",
  storeName: "Nhà Gỗ",
  orderCode: "DH500",
  storeOrderCode: "DH50010",
  placedAt: "2026-11-29T01:00:00Z",
  status: "ChoXacNhan",
  paymentMethod: "COD",
  paymentStatus: "Cho",
  total: "4990000",
  items: [
    {
      variantId: "1001",
      productId: "100",
      name: "Ghế bành Ôm",
      variantName: "Be",
      quantity: 1,
      unitPrice: "4990000",
      discount: "0",
      total: "4990000",
      imageUrl: null,
    },
  ],
  latestEvent: null,
  returnStatus: null,
}

function renderPage(
  personal: { birthDate: string | null; gender: string | null } = {
    birthDate: null,
    gender: null,
  }
) {
  server.use(
    http.get(`${API}/me`, () =>
      HttpResponse.json({
        id: "2",
        name: "Nguyễn Minh Anh",
        email: "minhanh@example.com",
        phone: "0900000123",
        avatarUrl: null,
        ...personal,
      })
    ),
    http.get(`${API}/me/addresses`, () =>
      HttpResponse.json({
        items: [
          {
            addressId: "1",
            recipientName: "Nguyễn Minh Anh",
            phone: "0900000123",
            address: "18 Nguyễn Văn Linh, Hải Châu, Đà Nẵng",
            isDefault: true,
          },
        ],
      })
    ),
    http.get(`${API}/orders`, ({ request }) => {
      const url = new URL(request.url)
      const status = url.searchParams.get("status") ?? "all"
      const items = status === "all" ? [recentOrder] : []
      return HttpResponse.json({
        items,
        nextCursor: null,
        total: TOTALS[status] ?? 0,
      })
    })
  )
  renderWithProviders(
    <NextIntlClientProvider
      locale="vi"
      messages={{ ...account, ...commerce }}
      timeZone="Asia/Ho_Chi_Minh"
    >
      <ProfileOverview />
    </NextIntlClientProvider>
  )
}

it("hiện thống kê đơn theo trạng thái và đơn gần đây như Figma", async () => {
  renderPage()

  const total = (await screen.findByText("Tổng số đơn")).parentElement!
  expect(await within(total).findByText("3")).toBeInTheDocument()
  for (const label of ["Đang giao", "Chờ xác nhận", "Đã nhận"]) {
    const tile = screen
      .getAllByText(label)
      .map((node) => node.parentElement!)
      .find((node) => node.querySelector("p + p, p + span"))!
    expect(await within(tile).findByText("1")).toBeInTheDocument()
  }

  const recent = await screen.findByRole("link", { name: /Ghế bành Ôm × 1/ })
  expect(recent).toHaveAttribute("href", "/orders/DH50010")
  expect(recent).toHaveTextContent("Đơn DH50010 · Nhà Gỗ")
  expect(await screen.findByText("0900000123")).toBeInTheDocument()
  expect(
    screen.getByText("18 Nguyễn Văn Linh, Hải Châu, Đà Nẵng")
  ).toBeInTheDocument()
  // Hạng thành viên, điểm chưa có API; ngày sinh, giới tính chưa khai báo.
  expect(screen.getAllByText("Chưa có")).toHaveLength(4)
})

it("hiện ngày sinh dạng ngày/tháng/năm và giới tính đã khai báo", async () => {
  renderPage({ birthDate: "2002-08-15", gender: "Nu" })

  expect(await screen.findByText("15/08/2002")).toBeInTheDocument()
  expect(screen.getByText("Nữ")).toBeInTheDocument()
  expect(screen.getAllByText("Chưa có")).toHaveLength(2)
})
