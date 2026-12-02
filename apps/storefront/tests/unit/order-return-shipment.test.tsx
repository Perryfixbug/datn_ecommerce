import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"

import { OrderReturnPanel } from "@/components/commerce/order-return-panel"
import type { ReturnDetail } from "@/components/commerce/commerce-types"

import base from "../../messages/vi.json"
import commerce from "../../messages/vi/commerce.json"
import engage from "../../messages/vi/engage.json"
import { server } from "../mocks/server"
import { fireEvent, renderWithProviders, screen, waitFor } from "../test-utils"

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn() }),
}))

const API = "http://localhost:3000/api/v1"

const awaitingShipment: ReturnDetail = {
  orderId: "11",
  storeId: "7",
  orderCode: "DH0001",
  storeOrderCode: "DS0001",
  returnCode: "HH0001",
  status: "ChoGuiTra",
  reason: "Hàng lỗi",
  description: "Chân bàn gãy",
  evidenceUrls: [],
  requestedAmount: "100000",
  returnShippingFeeBearer: "NguoiBan",
  requestedAt: "2026-11-28T02:00:00Z",
  sellerResponseDeadlineAt: "2026-12-01T02:00:00Z",
  respondedAt: "2026-11-29T02:00:00Z",
  acceptedAt: "2026-11-29T02:00:00Z",
  buyerShipDeadlineAt: "2026-12-06T02:00:00Z",
  shippedBackAt: null,
  returnTrackingCode: null,
  receivedBackAt: null,
  resolution: "NguoiBan",
  refusal: null,
  dispute: null,
  refund: null,
  completedAt: null,
  timeline: [],
}

describe("gửi hàng trả", () => {
  it("ẩn form sau khi gửi thành công, không cho gửi lặp (lỗi sheet #7)", async () => {
    let posts = 0
    server.use(
      http.get(`${API}/orders/11/stores/7/return`, () =>
        HttpResponse.json(awaitingShipment)
      ),
      http.post(`${API}/orders/11/stores/7/return/shipment`, () => {
        posts += 1
        return HttpResponse.json({
          ...awaitingShipment,
          status: "DangGuiTra",
          shippedBackAt: "2026-12-02T02:00:00Z",
          returnTrackingCode: "VD123",
        })
      })
    )

    // Trang chi tiết truyền canShip từ đơn tải theo mã; giữ true để mô phỏng đơn
    // chưa kịp tải lại — form vẫn phải đóng theo trạng thái phiếu mới.
    renderWithProviders(
      <NextIntlClientProvider
        locale="vi"
        messages={{ ...base, ...commerce, ...engage }}
        timeZone="Asia/Ho_Chi_Minh"
      >
        <OrderReturnPanel
          orderId="11"
          storeId="7"
          storeOrderCode="DS0001"
          canShip
        />
      </NextIntlClientProvider>
    )

    const input = await screen.findByPlaceholderText("Mã vận đơn (tùy chọn)")
    fireEvent.change(input, { target: { value: "VD123" } })
    fireEvent.click(screen.getByRole("button", { name: "Đã gửi hàng trả" }))

    await waitFor(() =>
      expect(
        screen.queryByPlaceholderText("Mã vận đơn (tùy chọn)")
      ).not.toBeInTheDocument()
    )
    expect(
      screen.queryByRole("button", { name: "Đã gửi hàng trả" })
    ).not.toBeInTheDocument()
    expect(posts).toBe(1)
  })
})
