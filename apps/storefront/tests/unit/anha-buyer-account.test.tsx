import { afterEach, expect, it, vi } from "vitest"
import { BuyerNotifications } from "@/components/anha-buyer-notifications"
import { BuyerOrderDetails } from "@/components/anha-buyer-orders"
import {
  fireEvent,
  renderWithProviders,
  screen,
  waitFor,
  within,
} from "../test-utils"

vi.mock("@/i18n/navigation", () => ({ Link: "a" }))

afterEach(() => vi.unstubAllGlobals())

it("reads notification details separately from marking them read", async () => {
  const item = {
    id: "7",
    title: "Đơn đã giao",
    content: "Đơn đã tới nơi.",
    read: false,
    sentAt: "2026-11-29T01:00:00Z",
  }
  const fetcher = vi.fn(async (url: string, options?: RequestInit) => {
    if (url === "/api/v1/notifications/7/read" && options?.method === "POST") {
      item.read = true
      return new Response(null, { status: 204 })
    }
    if (url === "/api/v1/notifications/7") return Response.json(item)
    return Response.json({
      items: [item],
      nextCursor: null,
      unreadCount: Number(!item.read),
    })
  })
  vi.stubGlobal("fetch", fetcher)
  renderWithProviders(<BuyerNotifications />)

  fireEvent.click(await screen.findByRole("button", { name: /Đơn đã giao/ }))
  const dialog = await screen.findByRole("dialog")
  const mark = await within(dialog).findByRole("button", {
    name: "Đánh dấu đã đọc",
  })
  expect(
    fetcher.mock.calls.some(([, options]) => options?.method === "POST")
  ).toBe(false)
  fireEvent.click(mark)
  await waitFor(() =>
    expect(fetcher).toHaveBeenCalledWith(
      "/api/v1/notifications/7/read",
      expect.objectContaining({ method: "POST" })
    )
  )
  await waitFor(() =>
    expect(
      within(dialog).queryByRole("button", { name: "Đánh dấu đã đọc" })
    ).not.toBeInTheDocument()
  )
})

it("only sends a scoped cancellation after a non-blank reason is confirmed", async () => {
  const item = {
    orderId: "12",
    storeId: "34",
    storeName: "Nhà Gỗ",
    orderCode: "DH12",
    storeOrderCode: "DR34",
    placedAt: "2026-11-29T01:00:00Z",
    status: "ChoXacNhan",
    total: "100000",
    items: [],
    latestEvent: null,
    shippingAddress: {
      recipient: "Người mua",
      phone: "0900000000",
      address: "Địa chỉ giao",
    },
    subtotal: "100000",
    shippingFee: "0",
    discount: "0",
    paymentMethod: "COD",
    timeline: [],
    availableActions: ["cancel"],
  }
  const fetcher = vi.fn(async (url: string, options?: RequestInit) => {
    if (url.endsWith("/cancellation") && options?.method === "POST") {
      item.status = "DaHuy"
      item.availableActions = []
      return new Response(null, { status: 204 })
    }
    return Response.json(item)
  })
  vi.stubGlobal("fetch", fetcher)
  renderWithProviders(<BuyerOrderDetails orderId="12" storeId="34" />)

  fireEvent.click(await screen.findByRole("button", { name: "Hủy đơn" }))
  const confirm = screen.getByRole("button", { name: "Xác nhận" })
  expect(confirm).toBeDisabled()
  fireEvent.change(screen.getByRole("textbox", { name: "Lý do hủy" }), {
    target: { value: " Đặt nhầm " },
  })
  fireEvent.click(confirm)
  await waitFor(() =>
    expect(fetcher).toHaveBeenCalledWith(
      "/api/v1/orders/12/stores/34/cancellation",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ reason: "Đặt nhầm" }),
      })
    )
  )
  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: "Hủy đơn" })
    ).not.toBeInTheDocument()
  )
})
