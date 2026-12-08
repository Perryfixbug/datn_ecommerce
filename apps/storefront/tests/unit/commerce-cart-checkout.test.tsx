import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { beforeEach, expect, it, vi } from "vitest"

import { AnhaCheckout } from "@/components/anha-checkout"
import type { CheckoutSource } from "@/components/commerce/checkout-helpers"
import { useCheckoutStore } from "@/lib/stores/checkout-store"

import commerce from "../../messages/vi/commerce.json"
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

const API = "http://localhost:3000/api/v1"

beforeEach(() => {
  sessionStorage.clear()
  useCheckoutStore.setState({ source: null, hydrated: false })
})

/** Nguồn báo giá do giỏ/mua ngay ghi vào store phiên trước khi mở /checkout. */
function renderCheckout(source?: CheckoutSource) {
  if (source) useCheckoutStore.getState().setSource(source)
  return renderWithProviders(
    <WithMessages>
      <AnhaCheckout />
    </WithMessages>
  )
}

function WithMessages({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider
      locale="vi"
      messages={commerce}
      timeZone="Asia/Ho_Chi_Minh"
    >
      {children}
    </NextIntlClientProvider>
  )
}

const addressBook = {
  items: [
    {
      addressId: "5",
      recipientName: "Minh Anh",
      phone: "0900000123",
      address: "36 Bạch Đằng",
      isDefault: false,
      type: "VanPhong",
    },
    {
      addressId: "6",
      recipientName: "Minh Anh",
      phone: "0900000123",
      address: "18 Nguyễn Văn Linh",
      isDefault: true,
      type: "NhaRieng",
    },
  ],
}

function quote(checkoutId: string, total: string) {
  return {
    checkoutId,
    expiresAt: "2026-11-29T10:15:00+07:00",
    address: {
      addressId: "6",
      recipientName: "Minh Anh",
      phone: "0900000123",
      address: "18 Nguyễn Văn Linh",
      provinceCode: "48",
      wardCode: "20194",
    },
    groups: [
      {
        storeId: "1",
        storeName: "Nhà Gỗ",
        items: [
          {
            cartItemId: "11",
            productId: "101",
            variantId: "201",
            productName: "Ghế bành Ôm",
            variantName: "Vải lanh",
            imageUrl: null,
            quantity: 1,
            retailPrice: "4990000",
            unitPrice: "4990000",
            wholesaleApplied: false,
            lineTotal: "4990000",
          },
        ],
        subtotal: "4990000",
        shippingFee: "0",
        voucher: null,
        discount: "0",
        total,
      },
    ],
    subtotal: "4990000",
    shippingFee: "0",
    discount: "0",
    total,
    methods: ["COD", "QR"],
    walletBalance: "0",
    walletPinSet: true,
  }
}

it("lấy báo giá bằng địa chỉ mặc định, xác nhận lại báo giá mới khi 409 và đặt đơn", async () => {
  let previewBody: unknown
  const placed: { body: unknown; key: string | null }[] = []
  server.use(
    http.get(`${API}/me/addresses`, () => HttpResponse.json(addressBook)),
    http.post(`${API}/checkout/preview`, async ({ request }) => {
      previewBody = await request.json()
      return HttpResponse.json(quote("c1", "4990000"))
    }),
    http.get(`${API}/checkout/:checkoutId/stores/1/vouchers`, () =>
      HttpResponse.json({ items: [] })
    ),
    http.post(`${API}/orders`, async ({ request }) => {
      placed.push({
        body: await request.json(),
        key: request.headers.get("Idempotency-Key"),
      })
      if (placed.length === 1)
        return HttpResponse.json(
          {
            error: { code: "QUOTE_CHANGED", message: "Giá vừa thay đổi." },
            quote: quote("c2", "5090000"),
          },
          { status: 409 }
        )
      return HttpResponse.json(
        {
          orderId: "900",
          orderCode: "DH900",
          storeOrders: [
            {
              storeId: "1",
              storeName: "Nhà Gỗ",
              storeOrderCode: "DR901",
              status: "ChoXacNhan",
              subtotal: "4990000",
              shippingFee: "0",
              discount: "0",
              total: "5090000",
            },
          ],
          paymentMethod: "COD",
          paymentStatus: "Cho",
          total: "5090000",
          paymentUrl: null,
          paymentExpiresAt: null,
          placedAt: "2026-11-29T10:00:00+07:00",
        },
        { status: 201 }
      )
    })
  )
  renderCheckout({ kind: "cart", cartItemIds: ["11"] })

  expect(await screen.findByText("Ghế bành Ôm")).toBeInTheDocument()
  expect(screen.getByRole("heading", { name: "Voucher" })).toBeInTheDocument()
  expect(previewBody).toEqual({ cartItemIds: ["11"], addressId: "6" })
  expect(
    await screen.findByText("Cửa hàng chưa có voucher khả dụng.")
  ).toBeInTheDocument()
  fireEvent.click(screen.getByRole("button", { name: "Tiếp tục đến địa chỉ" }))
  expect(screen.getByRole("radio", { name: /18 Nguyễn/ })).toBeChecked()
  fireEvent.click(screen.getByRole("button", { name: "Lưu và tiếp tục" }))

  expect(
    await screen.findByRole("heading", { name: "Thanh toán" })
  ).toBeInTheDocument()
  expect(
    screen.getByRole("radio", { name: /Thanh toán khi nhận hàng/ })
  ).toBeChecked()
  expect(screen.getByRole("radio", { name: /Ví Anhà/ })).toBeDisabled()
  fireEvent.click(screen.getByRole("button", { name: "Đặt hàng" }))

  expect(await screen.findByText(/Giá vừa thay đổi\./)).toBeInTheDocument()
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Đặt hàng" })).toBeEnabled()
  )
  fireEvent.click(screen.getByRole("button", { name: "Đặt hàng" }))

  expect(
    await screen.findByRole("heading", { name: "Đặt hàng thành công" })
  ).toBeInTheDocument()
  expect(screen.getByText("Mã đơn hàng · DH900")).toBeInTheDocument()
  expect(placed.map((item) => item.body)).toEqual([
    { checkoutId: "c1", paymentMethod: "COD" },
    { checkoutId: "c2", paymentMethod: "COD" },
  ])
  expect(placed[0]?.key).toMatch(/^[A-Za-z0-9_-]{16,128}$/)
  expect(placed[1]?.key).not.toBe(placed[0]?.key)
  // Đặt xong thì bỏ nguồn báo giá nhưng vẫn giữ màn hình kết quả.
  expect(useCheckoutStore.getState().source).toBeNull()
  expect(sessionStorage.getItem("checkout-source")).toContain('"source":null')
  expect(
    screen.getByRole("heading", { name: "Đặt hàng thành công" })
  ).toBeInTheDocument()
})

it("đọc lại nguồn báo giá từ sessionStorage khi tải lại trang", async () => {
  let previewBody: unknown
  server.use(
    http.get(`${API}/me/addresses`, () => HttpResponse.json(addressBook)),
    http.post(`${API}/checkout/preview`, async ({ request }) => {
      previewBody = await request.json()
      return HttpResponse.json(quote("c1", "4990000"))
    }),
    http.get(`${API}/checkout/:checkoutId/stores/1/vouchers`, () =>
      HttpResponse.json({ items: [] })
    )
  )
  sessionStorage.setItem(
    "checkout-source",
    JSON.stringify({
      state: { source: { kind: "cart", cartItemIds: ["11", "x"] } },
      version: 0,
    })
  )
  renderCheckout()
  expect(await screen.findByText("Ghế bành Ôm")).toBeInTheDocument()
  expect(previewBody).toEqual({ cartItemIds: ["11"], addressId: "6" })
})

it("báo chưa chọn sản phẩm khi không có nguồn báo giá", async () => {
  renderCheckout()
  expect(
    await screen.findByText(commerce.commerce.checkout.noSelection)
  ).toBeInTheDocument()
  expect(
    screen.getByRole("link", { name: commerce.commerce.checkout.openCart })
  ).toHaveAttribute("href", "/cart")
})

it("báo API chưa mở khi route báo giá trả 404 không có mã nghiệp vụ", async () => {
  server.use(
    http.get(`${API}/me/addresses`, () => HttpResponse.json(addressBook)),
    http.post(`${API}/checkout/preview`, () =>
      HttpResponse.json(
        { error: { code: "INTERNAL_ERROR", message: "Đã xảy ra lỗi máy chủ" } },
        { status: 404 }
      )
    )
  )
  renderCheckout({
    kind: "buyNow",
    productId: "1",
    variantId: "2",
    quantity: 1,
  })
  expect(
    await screen.findByText("API nghiệp vụ chưa được mở.")
  ).toBeInTheDocument()
})

it("GHN chưa tính được phí: báo lý do, thử lại thì hiện phí giao thật", async () => {
  let calls = 0
  server.use(
    http.get(`${API}/me/addresses`, () => HttpResponse.json(addressBook)),
    http.post(`${API}/checkout/preview`, () => {
      calls += 1
      if (calls === 1)
        return HttpResponse.json(
          {
            error: {
              code: "SHIPPING_UNAVAILABLE",
              message: "Chưa tính được phí vận chuyển, vui lòng thử lại sau",
            },
          },
          { status: 503 }
        )
      const next = quote("c1", "5025000")
      next.groups[0]!.shippingFee = "35000"
      next.shippingFee = "35000"
      return HttpResponse.json(next)
    }),
    http.get(`${API}/checkout/:checkoutId/stores/1/vouchers`, () =>
      HttpResponse.json({ items: [] })
    )
  )
  renderCheckout({ kind: "cart", cartItemIds: ["11"] })
  expect(
    await screen.findByText(
      "Chưa tính được phí vận chuyển, vui lòng thử lại sau"
    )
  ).toBeInTheDocument()
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }))
  expect(await screen.findByText("Ghế bành Ôm")).toBeInTheDocument()
  expect(calls).toBe(2)
  expect(screen.getAllByText(/35\.000/).length).toBeGreaterThan(0)
})

it("ví chưa đặt PIN: không chọn được Ví Anhà và có link đặt PIN", async () => {
  server.use(
    http.get(`${API}/me/addresses`, () => HttpResponse.json(addressBook)),
    http.post(`${API}/checkout/preview`, () =>
      HttpResponse.json({
        ...quote("c1", "4990000"),
        walletBalance: "6000000",
        walletPinSet: false,
      })
    ),
    http.get(`${API}/checkout/:checkoutId/stores/1/vouchers`, () =>
      HttpResponse.json({ items: [] })
    )
  )
  renderCheckout({ kind: "cart", cartItemIds: ["11"] })
  expect(await screen.findByText("Ghế bành Ôm")).toBeInTheDocument()
  fireEvent.click(screen.getByRole("button", { name: "Tiếp tục đến địa chỉ" }))
  fireEvent.click(screen.getByRole("button", { name: "Lưu và tiếp tục" }))
  expect(await screen.findByRole("radio", { name: /Ví Anhà/ })).toBeDisabled()
  expect(
    screen.getByText(/Ví phải có mã PIN mới dùng được/)
  ).toBeInTheDocument()
  expect(screen.getByRole("link", { name: "Đặt mã PIN" })).toHaveAttribute(
    "href",
    "/wallet"
  )
})

it("thanh toán bằng ví: bấm Đặt hàng mới mở hộp thoại PIN; sai PIN thì xóa ô và gửi lại cùng khóa", async () => {
  const placed: { body: unknown; key: string | null }[] = []
  server.use(
    http.get(`${API}/me/addresses`, () => HttpResponse.json(addressBook)),
    http.post(`${API}/checkout/preview`, () =>
      HttpResponse.json({
        ...quote("c1", "4990000"),
        methods: ["COD", "Vi"],
        walletBalance: "6000000",
      })
    ),
    http.get(`${API}/checkout/:checkoutId/stores/1/vouchers`, () =>
      HttpResponse.json({ items: [] })
    ),
    http.post(`${API}/orders`, async ({ request }) => {
      placed.push({
        body: await request.json(),
        key: request.headers.get("Idempotency-Key"),
      })
      if (placed.length === 1)
        return HttpResponse.json(
          {
            error: {
              code: "WALLET_PIN_INVALID",
              message: "Mã PIN không đúng, còn 4 lần thử",
            },
          },
          { status: 400 }
        )
      if (placed.length === 2)
        return HttpResponse.json(
          {
            error: {
              code: "WALLET_PIN_LOCKED",
              message: "Nhập sai mã PIN quá 5 lần, ví tạm khóa 30 phút",
            },
          },
          { status: 409 }
        )
      return HttpResponse.json({}, { status: 500 })
    })
  )
  renderCheckout({ kind: "cart", cartItemIds: ["11"] })
  expect(await screen.findByText("Ghế bành Ôm")).toBeInTheDocument()
  fireEvent.click(screen.getByRole("button", { name: "Tiếp tục đến địa chỉ" }))
  fireEvent.click(screen.getByRole("button", { name: "Lưu và tiếp tục" }))
  fireEvent.click(await screen.findByRole("radio", { name: /Ví Anhà/ }))

  // Chưa bấm Đặt hàng thì chưa có ô nhập PIN.
  expect(screen.queryByLabelText(/Mã PIN Ví Anhà/)).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: "Đặt hàng" }))
  const dialog = await screen.findByRole("dialog", {
    name: "Xác nhận thanh toán bằng Ví Anhà",
  })
  expect(dialog).toHaveTextContent("4.990.000")
  const pin = screen.getByLabelText(/Mã PIN Ví Anhà/)
  const confirm = screen.getByRole("button", { name: "Xác nhận thanh toán" })
  expect(confirm).toBeDisabled()
  fireEvent.change(pin, { target: { value: "12a345" } })
  expect(pin).toHaveValue("12345")
  expect(confirm).toBeDisabled()
  fireEvent.change(pin, { target: { value: "000000" } })
  fireEvent.click(confirm)
  // Sai PIN: báo lỗi ngay trong hộp thoại và xóa ô để nhập lại.
  expect(
    await screen.findByText("Mã PIN không đúng, còn 4 lần thử")
  ).toBeInTheDocument()
  expect(screen.getByRole("dialog")).toBeInTheDocument()
  expect(pin).toHaveValue("")

  fireEvent.change(pin, { target: { value: "123456" } })
  fireEvent.click(screen.getByRole("button", { name: "Xác nhận thanh toán" }))
  expect(
    await screen.findByRole("link", {
      name: commerce.commerce.checkout.openWalletPin,
    })
  ).toHaveAttribute("href", "/wallet")
  expect(placed.map((item) => item.body)).toEqual([
    { checkoutId: "c1", paymentMethod: "Vi", walletPin: "000000" },
    { checkoutId: "c1", paymentMethod: "Vi", walletPin: "123456" },
  ])
  // PIN không thuộc dấu vân tay nên lần gửi lại dùng cùng khóa chống ghi trùng.
  expect(placed[1]!.key).toBe(placed[0]!.key)
})
