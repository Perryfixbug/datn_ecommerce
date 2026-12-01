import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { expect, it, vi } from "vitest"

import { OrderDetail } from "@/components/seller-orders/order-detail"
import { ReturnDetail } from "@/components/seller-orders/return-detail"

import seller from "../../messages/vi/seller.json"
import sellerOrders from "../../messages/vi/sellerOrders.json"
import { server } from "../mocks/server"
import { fireEvent, renderWithProviders, screen, waitFor } from "../test-utils"
import { mockUploads, uploadedUrl } from "../upload-mocks"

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
  useRouter: () => ({ push: vi.fn() }),
}))

const API = "http://localhost:3000/api/v1/seller/stores/7/orders/41"

function WithMessages({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider
      locale="vi"
      messages={{ ...seller, ...sellerOrders }}
      timeZone="Asia/Ho_Chi_Minh"
    >
      {children}
    </NextIntlClientProvider>
  )
}

const order = {
  orderId: "41",
  storeId: "7",
  orderCode: "DH2611240027",
  storeOrderCode: "DHS2611240027",
  buyerName: "Nguyễn Minh Anh",
  placedAt: "2026-11-24T03:42:00.000Z",
  status: "ChoXacNhan",
  paymentMethod: "Vi",
  paymentStatus: "ThanhCong",
  total: "4290000",
  items: [
    {
      variantId: "301",
      productId: "30",
      name: "Ghế bành Ôm",
      variantName: "Vải bố kem",
      quantity: 1,
      unitPrice: "4290000",
      discount: "0",
      total: "4290000",
      imageUrl: null,
    },
  ],
  returnStatus: null,
  shippingAddress: {
    recipientName: "Nguyễn Minh Anh",
    phone: "0901234567",
    province: "Hà Nội",
    ward: "Phường Láng",
    detail: "12 Láng Hạ",
    address: "12 Láng Hạ, Phường Láng, Hà Nội",
  },
  note: null,
  voucherCode: null,
  subtotal: "4290000",
  shippingFee: "0",
  discount: "0",
  trackingCode: null,
  timestamps: {
    placedAt: "2026-11-24T03:42:00.000Z",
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
  timeline: [
    {
      eventId: "1",
      type: "DatHang",
      actor: "NguoiMua",
      title: "Người mua đặt hàng",
      description: null,
      occurredAt: "2026-11-24T03:42:00.000Z",
    },
  ],
  availableActions: ["confirm", "reject"],
}

function renderOrder() {
  return renderWithProviders(
    <WithMessages>
      <OrderDetail storeId="7" orderId="41" />
    </WithMessages>
  )
}

it("hiển thị chi tiết và chỉ các thao tác trong availableActions", async () => {
  server.use(http.get(API, () => HttpResponse.json(order)))
  renderOrder()

  expect(
    await screen.findByRole("heading", { name: "Đơn DHS2611240027" })
  ).toBeInTheDocument()
  expect(screen.getByText("Ghế bành Ôm")).toBeInTheDocument()
  expect(
    screen.getByText("12 Láng Hạ, Phường Láng, Hà Nội")
  ).toBeInTheDocument()
  expect(screen.getByText("Người mua đặt hàng")).toBeInTheDocument()
  expect(
    screen.getByRole("button", { name: "Xác nhận đơn" })
  ).toBeInTheDocument()
  expect(
    screen.queryByRole("button", { name: "Chuyển sang Đang giao" })
  ).not.toBeInTheDocument()
})

it("từ chối đơn bắt buộc lý do rồi cập nhật trạng thái từ response", async () => {
  let body: unknown
  let calls = 0
  server.use(
    http.get(API, () =>
      HttpResponse.json(
        calls ? { ...order, status: "DaHuy", availableActions: [] } : order
      )
    ),
    http.post(`${API}/rejection`, async ({ request }) => {
      calls += 1
      body = await request.json()
      return HttpResponse.json({
        ...order,
        status: "DaHuy",
        availableActions: [],
      })
    })
  )
  renderOrder()

  fireEvent.click(await screen.findByRole("button", { name: "Từ chối đơn" }))
  const dialog = await screen.findByRole("dialog")
  const submit = Array.from(dialog.querySelectorAll("button")).find(
    (button) => button.textContent === "Từ chối đơn"
  )!
  fireEvent.click(submit)
  expect(
    await screen.findByText("Vui lòng nhập thông tin này.")
  ).toBeInTheDocument()
  expect(calls).toBe(0)

  fireEvent.change(screen.getByLabelText("Lý do từ chối"), {
    target: { value: "  Hết hàng  " },
  })
  fireEvent.click(submit)
  await waitFor(() => expect(body).toEqual({ reason: "Hết hàng" }))
  expect(await screen.findByText("Đã hủy")).toBeInTheDocument()
  expect(
    screen.getByText("Không có thao tác nào ở trạng thái hiện tại.")
  ).toBeInTheDocument()
})

it("báo API chưa mở khi chi tiết đơn trả 404", async () => {
  server.use(http.get(API, () => new HttpResponse(null, { status: 404 })))
  renderOrder()
  expect(
    await screen.findByText("API nghiệp vụ chưa được mở.")
  ).toBeInTheDocument()
})

const returnDetail = {
  orderId: "41",
  storeId: "7",
  orderCode: "DH2611240027",
  storeOrderCode: "DHS2611240027",
  returnCode: "HH0001",
  status: "ChoNguoiBan",
  reason: "Sai màu",
  description: "Ghế màu xám thay vì kem",
  evidenceUrls: ["https://cdn.example/1.jpg", "/a.jpg", "/b.jpg", "/c.mp4"],
  requestedAmount: "4290000",
  returnShippingFeeBearer: "NguoiBan",
  requestedAt: "2026-11-27T03:00:00.000Z",
  sellerResponseDeadlineAt: "2026-11-30T03:00:00.000Z",
  respondedAt: null,
  acceptedAt: null,
  buyerShipDeadlineAt: null,
  shippedBackAt: null,
  returnTrackingCode: null,
  receivedBackAt: null,
  resolution: null,
  refusal: null,
  dispute: null,
  refund: null,
  completedAt: null,
  timeline: [],
}

it("từ chối hoàn hàng giới hạn ảnh theo bằng chứng còn lại của hồ sơ", async () => {
  const { signatureBodies } = mockUploads()
  let body: unknown
  let current: Record<string, unknown> = returnDetail
  server.use(
    http.get(`${API}/return`, () => HttpResponse.json(current)),
    http.get(API, () =>
      HttpResponse.json({
        ...order,
        status: "DangHoanHang",
        availableActions: ["acceptReturn", "refuseReturn"],
      })
    ),
    http.post(`${API}/return/refusal`, async ({ request }) => {
      body = await request.json()
      current = {
        ...returnDetail,
        status: "DangTranhChap",
        dispute: {
          disputeId: "dispute:41:7",
          status: "ChoXuLy",
          outcome: null,
          reason: null,
          openedAt: "2026-11-28T03:00:00.000Z",
          decidedAt: null,
        },
      }
      return HttpResponse.json(current)
    })
  )
  renderWithProviders(
    <WithMessages>
      <ReturnDetail storeId="7" orderId="41" />
    </WithMessages>
  )

  expect(await screen.findByText("Shop chịu (lỗi từ shop)")).toBeInTheDocument()
  fireEvent.click(
    await screen.findByRole("button", { name: "Từ chối hoàn hàng" })
  )
  expect(await screen.findByText(/Còn 2 ảnh cho hồ sơ này/)).toBeInTheDocument()

  fireEvent.change(screen.getByLabelText("Lý do từ chối"), {
    target: { value: "Hàng đúng mô tả" },
  })
  // Chọn 3 tệp: chỉ 2 tệp đầu được tải vì hồ sơ còn 2 chỗ.
  fireEvent.change(
    screen.getByLabelText("Ảnh bằng chứng (tùy chọn)", {
      selector: 'input[type="file"]',
    }),
    {
      target: {
        files: ["x", "y", "z"].map(
          (name) =>
            new File([new Uint8Array(64)], `${name}.png`, { type: "image/png" })
        ),
      },
    }
  )
  expect(await screen.findByText("Đã đạt tối đa 2 tệp.")).toBeInTheDocument()
  expect(signatureBodies).toEqual([
    { purpose: "evidence", caseCode: "HH0001" },
    { purpose: "evidence", caseCode: "HH0001" },
  ])

  const dialog = screen.getByRole("dialog")
  fireEvent.click(
    Array.from(dialog.querySelectorAll("button")).find(
      (button) => button.textContent === "Từ chối hoàn hàng"
    )!
  )
  await waitFor(() =>
    expect(body).toEqual({
      reason: "Hàng đúng mô tả",
      evidenceUrls: [uploadedUrl(1), uploadedUrl(2)],
    })
  )
  expect(await screen.findByText("Chờ sàn phân xử")).toBeInTheDocument()
})
