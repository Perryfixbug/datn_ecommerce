import { delay, http, HttpResponse } from "msw"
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

const shipped: ReturnDetail = {
  ...awaitingShipment,
  status: "DangGuiTra",
  shippedBackAt: "2026-12-02T02:00:00Z",
  returnTrackingCode: "VD123",
}

const PLACEHOLDER = "Mã vận đơn (tùy chọn)"
const SUBMIT = "Đã gửi hàng trả"

function renderPanel() {
  return renderWithProviders(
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

  it("hiện mã vận đơn chỉ đọc và làm mới phiếu từ máy chủ sau khi gửi", async () => {
    let gets = 0
    server.use(
      http.get(`${API}/orders/11/stores/7/return`, () => {
        gets += 1
        return HttpResponse.json(gets === 1 ? awaitingShipment : shipped)
      }),
      http.post(`${API}/orders/11/stores/7/return/shipment`, () =>
        HttpResponse.json(shipped)
      )
    )
    renderPanel()

    fireEvent.change(await screen.findByPlaceholderText(PLACEHOLDER), {
      target: { value: "VD123" },
    })
    fireEvent.click(screen.getByRole("button", { name: SUBMIT }))

    expect(await screen.findByText("Mã vận đơn gửi trả")).toBeInTheDocument()
    expect(screen.getByText("VD123")).toBeInTheDocument()
    expect(screen.queryByPlaceholderText(PLACEHOLDER)).not.toBeInTheDocument()
    await waitFor(() => expect(gets).toBeGreaterThanOrEqual(2))
  })

  it("khóa nút khi đang gửi và bỏ qua lần gửi lặp trước khi có phản hồi", async () => {
    let posts = 0
    server.use(
      http.get(`${API}/orders/11/stores/7/return`, () =>
        HttpResponse.json(awaitingShipment)
      ),
      http.post(`${API}/orders/11/stores/7/return/shipment`, async () => {
        posts += 1
        await delay(50)
        return HttpResponse.json(shipped)
      })
    )
    renderPanel()

    const input = await screen.findByPlaceholderText(PLACEHOLDER)
    fireEvent.change(input, { target: { value: "VD123" } })
    const form = input.closest("form")
    expect(form).toHaveAttribute("method", "post")
    // Hai lần submit liền nhau trong cùng tick, trước khi isPending render lại.
    fireEvent.submit(form!)
    fireEvent.submit(form!)

    expect(
      await screen.findByRole("button", { name: "Đang gửi…" })
    ).toBeDisabled()
    expect(input).toBeDisabled()
    await waitFor(() =>
      expect(screen.queryByPlaceholderText(PLACEHOLDER)).not.toBeInTheDocument()
    )
    expect(posts).toBe(1)
  })

  it("không mở lại form khi lần tải lại phiếu còn dữ liệu cũ", async () => {
    let gets = 0
    server.use(
      http.get(`${API}/orders/11/stores/7/return`, () => {
        gets += 1
        return HttpResponse.json(awaitingShipment)
      }),
      http.post(`${API}/orders/11/stores/7/return/shipment`, () =>
        HttpResponse.json(shipped)
      )
    )
    renderPanel()

    fireEvent.change(await screen.findByPlaceholderText(PLACEHOLDER), {
      target: { value: "VD123" },
    })
    fireEvent.click(screen.getByRole("button", { name: SUBMIT }))

    await waitFor(() => expect(gets).toBeGreaterThanOrEqual(2))
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: SUBMIT })).toBeNull()
    )
    expect(screen.queryByPlaceholderText(PLACEHOLDER)).not.toBeInTheDocument()
  })

  it("không hiện form khi phiếu đã có mã vận đơn", async () => {
    server.use(
      http.get(`${API}/orders/11/stores/7/return`, () =>
        HttpResponse.json({ ...awaitingShipment, returnTrackingCode: "VD999" })
      )
    )
    renderPanel()

    expect(await screen.findByText("VD999")).toBeInTheDocument()
    expect(screen.queryByPlaceholderText(PLACEHOLDER)).not.toBeInTheDocument()
  })

  it("cho gửi lại khi lần gửi trước lỗi", async () => {
    let posts = 0
    server.use(
      http.get(`${API}/orders/11/stores/7/return`, () =>
        HttpResponse.json(awaitingShipment)
      ),
      http.post(`${API}/orders/11/stores/7/return/shipment`, () => {
        posts += 1
        return posts === 1
          ? HttpResponse.json(
              { code: "INTERNAL_ERROR", message: "Lỗi" },
              { status: 500 }
            )
          : HttpResponse.json(shipped)
      })
    )
    renderPanel()

    fireEvent.change(await screen.findByPlaceholderText(PLACEHOLDER), {
      target: { value: "VD123" },
    })
    fireEvent.click(screen.getByRole("button", { name: SUBMIT }))
    await waitFor(() =>
      expect(screen.getByRole("button", { name: SUBMIT })).toBeEnabled()
    )
    await waitFor(() => expect(posts).toBe(1))
    fireEvent.click(screen.getByRole("button", { name: SUBMIT }))

    await waitFor(() =>
      expect(screen.queryByPlaceholderText(PLACEHOLDER)).not.toBeInTheDocument()
    )
    expect(posts).toBe(2)
  })
})
