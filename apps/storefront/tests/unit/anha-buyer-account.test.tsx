import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { expect, it, vi } from "vitest"

import { BuyerNotifications } from "@/components/anha-buyer-notifications"
import { BuyerOrderDetails } from "@/components/anha-buyer-orders"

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

const push = vi.fn()
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock("sonner", () => ({ toast }))
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push }),
}))

const API = "http://localhost:3000/api/v1"

function WithMessages({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider
      locale="vi"
      messages={{ ...commerce, ...engage }}
      timeZone="Asia/Ho_Chi_Minh"
    >
      {children}
    </NextIntlClientProvider>
  )
}

it("reads notification details separately from marking them read", async () => {
  const item = {
    id: "7",
    type: "DonHang" as const,
    title: "Đơn đã giao",
    content: "Đơn đã tới nơi.",
    read: false,
    sentAt: "2026-11-29T01:00:00Z",
  }
  const posts: string[] = []
  server.use(
    http.get(`${API}/notifications`, () =>
      HttpResponse.json({
        items: [item],
        nextCursor: null,
        unreadCount: Number(!item.read),
      })
    ),
    http.get(`${API}/notifications/7`, () =>
      HttpResponse.json({ ...item, target: null })
    ),
    http.post(`${API}/notifications/7/read`, ({ request }) => {
      posts.push(request.url)
      item.read = true
      return HttpResponse.json({ ...item, target: null })
    })
  )
  renderWithProviders(
    <WithMessages>
      <BuyerNotifications />
    </WithMessages>
  )

  fireEvent.click(await screen.findByRole("button", { name: /Đơn đã giao/ }))
  const dialog = await screen.findByRole("dialog")
  const mark = await within(dialog).findByRole("button", {
    name: "Đánh dấu đã đọc",
  })
  // Mở chi tiết chỉ GET, không tự đánh dấu đã đọc (R-06).
  expect(posts).toHaveLength(0)
  fireEvent.click(mark)
  await waitFor(() => expect(posts).toEqual([`${API}/notifications/7/read`]))
  await waitFor(() =>
    expect(
      within(dialog).queryByRole("button", { name: "Đánh dấu đã đọc" })
    ).not.toBeInTheDocument()
  )
})

it("only sends a scoped cancellation after a non-blank reason is confirmed", async () => {
  const order = {
    orderId: "12",
    storeId: "34",
    storeName: "Nhà Gỗ",
    orderCode: "DH12",
    storeOrderCode: "DR34",
    placedAt: "2026-11-29T01:00:00Z",
    status: "ChoXacNhan",
    paymentMethod: "COD",
    paymentStatus: "Cho",
    total: "100000",
    items: [],
    latestEvent: null,
    returnStatus: null,
    shippingAddress: {
      recipientName: "Người mua",
      phone: "0900000000",
      province: "Hà Nội",
      ward: "Phường Ba Đình",
      detail: "Địa chỉ giao",
      address: "Địa chỉ giao, Phường Ba Đình, Hà Nội",
    },
    note: null,
    voucherCode: null,
    subtotal: "100000",
    shippingFee: "0",
    discount: "0",
    trackingCode: null,
    timestamps: {
      placedAt: "2026-11-29T01:00:00Z",
      confirmedAt: null,
      shippedAt: null,
      expectedDeliveryDate: null,
      deliveredAt: null,
      autoCompleteAt: null,
      receivedAt: null,
      receiptConfirmedBy: null,
      returnDeadlineAt: null,
      cancelledAt: null as string | null,
    },
    cancellation: null as null | {
      cancelledBy: string
      reason: string
      cancelledAt: string
    },
    refund: null,
    returnRequest: null,
    timeline: [],
    availableActions: ["cancel"],
  }
  const bodies: unknown[] = []
  // Trang tải đơn theo mã đơn shop; thao tác vẫn gọi theo id lấy từ dữ liệu.
  const DETAIL = `${API}/orders/12/stores/34`
  server.use(
    http.get(`${API}/orders/by-code/DR34`, () => HttpResponse.json(order)),
    http.post(`${DETAIL}/cancellation`, async ({ request }) => {
      bodies.push(await request.json())
      order.status = "DaHuy"
      order.availableActions = []
      order.timestamps.cancelledAt = "2026-11-29T02:00:00Z"
      order.cancellation = {
        cancelledBy: "NguoiMua",
        reason: "Đặt nhầm",
        cancelledAt: "2026-11-29T02:00:00Z",
      }
      return HttpResponse.json(order)
    })
  )
  renderWithProviders(
    <WithMessages>
      <BuyerOrderDetails storeOrderCode="DR34" />
    </WithMessages>
  )

  fireEvent.click(await screen.findByRole("button", { name: "Hủy đơn" }))
  const confirm = await screen.findByRole("button", {
    name: "Xác nhận hủy đơn",
  })
  expect(confirm).toBeDisabled()
  const reason = screen.getByRole("textbox", { name: "Lý do hủy" })
  fireEvent.change(reason, { target: { value: "   " } })
  expect(confirm).toBeDisabled()
  fireEvent.change(reason, { target: { value: " Đặt nhầm " } })
  expect(confirm).toBeEnabled()
  fireEvent.click(confirm)
  await waitFor(() => expect(bodies).toEqual([{ reason: "Đặt nhầm" }]))
  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: "Hủy đơn" })
    ).not.toBeInTheDocument()
  )
})

function pendingQrOrder() {
  return {
    orderId: "12",
    storeId: "34",
    storeName: "Nhà Gỗ",
    orderCode: "DH12",
    storeOrderCode: "DR34",
    placedAt: "2026-11-29T01:00:00Z",
    status: "ChoXacNhan",
    paymentMethod: "QR",
    paymentStatus: "Cho",
    total: "100000",
    items: [],
    latestEvent: null,
    returnStatus: null,
    shippingAddress: {
      recipientName: "Người mua",
      phone: "0900000000",
      province: "Hà Nội",
      ward: "Phường Ba Đình",
      detail: "Địa chỉ giao",
      address: "Địa chỉ giao, Phường Ba Đình, Hà Nội",
    },
    note: null,
    voucherCode: null,
    subtotal: "100000",
    shippingFee: "0",
    discount: "0",
    trackingCode: null,
    timestamps: {
      placedAt: "2026-11-29T01:00:00Z",
      confirmedAt: null,
      shippedAt: null,
      expectedDeliveryDate: null,
      deliveredAt: null,
      autoCompleteAt: null,
      receivedAt: null,
      receiptConfirmedBy: null,
      returnDeadlineAt: null,
      cancelledAt: null,
    },
    cancellation: null,
    refund: null,
    returnRequest: null,
    timeline: [],
    availableActions: ["cancel"],
  }
}

it("đơn VNPay đang chờ: hủy để đưa hàng về giỏ rồi chuyển tới giỏ hàng", async () => {
  const calls: string[] = []
  server.use(
    http.get(`${API}/orders/by-code/DR34`, () =>
      HttpResponse.json(pendingQrOrder())
    ),
    http.post(`${API}/orders/12/payment/cancellation`, ({ request }) => {
      calls.push(request.url)
      return new HttpResponse(null, { status: 204 })
    })
  )
  renderWithProviders(
    <WithMessages>
      <BuyerOrderDetails storeOrderCode="DR34" />
    </WithMessages>
  )

  expect(
    await screen.findByRole("button", { name: "Thanh toán ngay" })
  ).toBeEnabled()
  fireEvent.click(screen.getByRole("button", { name: "Hủy và đặt lại" }))
  await waitFor(() =>
    expect(calls).toEqual([`${API}/orders/12/payment/cancellation`])
  )
  await waitFor(() => expect(push).toHaveBeenCalledWith("/cart"))
  expect(toast.success).toHaveBeenCalledWith(
    "Đã hủy đơn, sản phẩm đã về giỏ hàng."
  )
})

it("đơn VNPay đang chờ: link không phải VNPay thì không chuyển hướng", async () => {
  server.use(
    http.get(`${API}/orders/by-code/DR34`, () =>
      HttpResponse.json(pendingQrOrder())
    ),
    http.post(`${API}/orders/12/payment`, () =>
      HttpResponse.json({
        paymentUrl: "https://evil.example/pay",
        paymentExpiresAt: "2026-11-29T01:15:00Z",
      })
    )
  )
  renderWithProviders(
    <WithMessages>
      <BuyerOrderDetails storeOrderCode="DR34" />
    </WithMessages>
  )

  const pay = await screen.findByRole("button", { name: "Thanh toán ngay" })
  fireEvent.click(pay)
  await waitFor(() =>
    expect(toast.error).toHaveBeenCalledWith(
      "Liên kết thanh toán không hợp lệ. Vui lòng thử lại."
    )
  )
  expect(pay).toBeEnabled()
})
