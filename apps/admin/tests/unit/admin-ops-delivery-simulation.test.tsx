import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"

import {
  DeliverySimulation,
  shippingOrderCode,
} from "@/components/admin-ops/delivery-simulation"
import messages from "@/messages/vi/adminOps.json"

import { server } from "../mocks/server"
import { fireEvent, renderWithProviders, screen, waitFor } from "../test-utils"

const replace = vi.fn()
vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ replace }),
}))
const toastSuccess = vi.fn()
vi.mock("sonner", () => ({
  toast: {
    success: (message: string) => toastSuccess(message),
    error: vi.fn(),
  },
}))

const API = "http://localhost:3000/api/v1/admin/delivery-simulation"

const order = {
  orderId: "900",
  storeId: "10",
  orderCode: "DH900",
  storeOrderCode: "DS900",
  storeName: "Shop Gỗ",
  recipientName: "Người A",
  shippedAt: "2026-12-10T02:00:00Z",
  simulatedDeliveryAt: "2026-12-13T02:00:00Z",
  itemCount: 2,
  total: "230000",
}

function renderIntl(ui: ReactNode) {
  return renderWithProviders(
    <NextIntlClientProvider
      locale="vi"
      messages={messages}
      timeZone="Asia/Ho_Chi_Minh"
    >
      {ui}
    </NextIntlClientProvider>
  )
}

describe("giả lập giao hàng (admin)", () => {
  it("mã hiển thị ưu tiên mã đơn shop, rồi mã đơn, rồi ID", () => {
    expect(shippingOrderCode(order)).toBe("DS900")
    expect(shippingOrderCode({ ...order, storeOrderCode: null })).toBe("DH900")
    expect(
      shippingOrderCode({ ...order, storeOrderCode: null, orderCode: null })
    ).toBe("#900")
  })

  it("tắt DELIVERY_SIMULATION_TOOLS: hiện thông báo, không gọi danh sách", async () => {
    const listed = vi.fn()
    server.use(
      http.get(`${API}/status`, () => HttpResponse.json({ enabled: false })),
      http.get(`${API}/orders`, () => {
        listed()
        return HttpResponse.json({ items: [], total: 0, nextCursor: null })
      })
    )
    renderIntl(<DeliverySimulation />)
    expect(
      await screen.findByText(
        /Tính năng đang tắt \(DELIVERY_SIMULATION_TOOLS\)/
      )
    ).toBeInTheDocument()
    expect(screen.queryByRole("search")).not.toBeInTheDocument()
    expect(listed).not.toHaveBeenCalled()
  })

  it("liệt kê đơn đang giao, xác nhận Giao ngay gọi POST rồi tải lại danh sách", async () => {
    let lists = 0
    const posts: string[] = []
    const queries: (string | null)[] = []
    server.use(
      http.get(`${API}/status`, () => HttpResponse.json({ enabled: true })),
      http.get(`${API}/orders`, ({ request }) => {
        lists += 1
        queries.push(new URL(request.url).searchParams.get("q"))
        return HttpResponse.json(
          lists === 1
            ? { items: [order], total: 1, nextCursor: null }
            : { items: [], total: 0, nextCursor: null }
        )
      }),
      http.post(
        `${API}/orders/:orderId/stores/:storeId/deliver`,
        ({ request }) => {
          posts.push(new URL(request.url).pathname)
          return HttpResponse.json({
            orderId: "900",
            storeId: "10",
            storeOrderCode: "DS900",
            status: "DaGiao",
            deliveredAt: "2026-12-11T02:00:00Z",
            receiptDeadlineAt: "2026-12-18T02:00:00Z",
          })
        }
      )
    )
    renderIntl(<DeliverySimulation search="ds900" />)
    expect(await screen.findByText("DS900")).toBeInTheDocument()
    expect(screen.getByText("Shop Gỗ")).toBeInTheDocument()
    expect(screen.getByText("Người A")).toBeInTheDocument()
    expect(queries[0]).toBe("ds900")

    fireEvent.click(screen.getByRole("button", { name: "Giao ngay" }))
    const dialog = await screen.findByRole("dialog")
    expect(dialog).toHaveTextContent("Đơn DS900 sẽ chuyển sang Đã giao")
    fireEvent.click(
      Array.from(dialog.querySelectorAll("button")).find(
        (button) => button.textContent === "Giao ngay"
      )!
    )
    await waitFor(() =>
      expect(posts).toEqual([
        "/api/v1/admin/delivery-simulation/orders/900/stores/10/deliver",
      ])
    )
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith(
        "Đơn DS900 đã chuyển sang Đã giao."
      )
    )
    expect(
      await screen.findByText("Không có đơn đang giao khớp mã đã nhập.")
    ).toBeInTheDocument()
    expect(lists).toBeGreaterThanOrEqual(2)
  })

  it("tìm kiếm cắt khoảng trắng và đưa từ khóa lên URL", async () => {
    server.use(
      http.get(`${API}/status`, () => HttpResponse.json({ enabled: true })),
      http.get(`${API}/orders`, () =>
        HttpResponse.json({ items: [], total: 0, nextCursor: null })
      )
    )
    renderIntl(<DeliverySimulation />)
    expect(
      await screen.findByText("Không có đơn nào đang giao.")
    ).toBeInTheDocument()
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "  DH901 " },
    })
    fireEvent.submit(screen.getByRole("search"))
    expect(replace).toHaveBeenCalledWith({
      pathname: "/delivery-simulation",
      query: { q: "DH901" },
    })
  })
})
