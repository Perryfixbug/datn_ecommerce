import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { expect, it, vi } from "vitest"

import { VoucherDetail } from "@/components/seller-growth/voucher-detail"

import seller from "../../messages/vi/seller.json"
import sellerGrowth from "../../messages/vi/sellerGrowth.json"
import { server } from "../mocks/server"
import { fireEvent, renderWithProviders, screen, waitFor } from "../test-utils"

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    ...props
  }: {
    href: string | { pathname: string; query?: Record<string, string> }
    children: ReactNode
  }) => (
    <a
      href={
        typeof href === "string"
          ? href
          : `${href.pathname}?${new URLSearchParams(href.query)}`
      }
      {...props}
    >
      {children}
    </a>
  ),
}))

const API = "http://localhost:3000/api/v1/seller/stores/7/vouchers"

const voucher = {
  voucherId: "12",
  storeId: "7",
  name: "Giảm cuối tuần",
  code: "SALE10",
  discountType: "PhanTram",
  discountValue: "10",
  maxDiscount: "50000",
  minOrderValue: "200000",
  usageLimit: 100,
  usedCount: 4,
  startsAt: "2026-11-01T01:00:00Z",
  endsAt: "2026-12-01T01:00:00Z",
  status: "DangDienRa",
  createdAt: "2026-10-30T01:00:00Z",
  updatedAt: "2026-10-30T01:00:00Z",
}

function renderDetail() {
  return renderWithProviders(
    <NextIntlClientProvider
      locale="vi"
      messages={{ ...seller, ...sellerGrowth }}
      timeZone="Asia/Ho_Chi_Minh"
    >
      <VoucherDetail storeId="7" voucherId="12" />
    </NextIntlClientProvider>
  )
}

it("kết thúc voucher sau khi xác nhận và ẩn nút kết thúc", async () => {
  const ended = vi.fn()
  server.use(
    http.get(`${API}/12`, () => HttpResponse.json(voucher)),
    http.post(`${API}/12/end`, () => {
      ended()
      return HttpResponse.json({ ...voucher, status: "DaKetThuc" })
    })
  )
  renderDetail()

  expect(await screen.findByText("Giảm cuối tuần")).toBeInTheDocument()
  expect(screen.getByText("10% (tối đa 50.000 ₫)")).toBeInTheDocument()
  expect(screen.getByText("4/100")).toBeInTheDocument()
  expect(
    screen.getByText(/Muốn thay đổi, hãy kết thúc và tạo voucher mới/)
  ).toBeInTheDocument()

  fireEvent.click(screen.getByRole("button", { name: "Kết thúc voucher" }))
  const dialog = await screen.findByRole("alertdialog")
  fireEvent.click(
    Array.from(dialog.querySelectorAll("button")).find(
      (button) => button.textContent === "Kết thúc voucher"
    )!
  )

  await waitFor(() => expect(ended).toHaveBeenCalledTimes(1))
  expect(await screen.findByText("Đã kết thúc")).toBeInTheDocument()
  expect(
    screen.queryByRole("button", { name: "Kết thúc voucher" })
  ).not.toBeInTheDocument()
})

it("báo API nghiệp vụ chưa mở khi backend trả 404", async () => {
  server.use(
    http.get(`${API}/12`, () =>
      HttpResponse.json(
        { error: { code: "NOT_FOUND", message: "Not found" } },
        { status: 404 }
      )
    )
  )
  renderDetail()
  expect(await screen.findByRole("alert")).toHaveTextContent(
    seller.seller.errors.notOpen
  )
})
