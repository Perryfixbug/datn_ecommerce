import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { beforeEach, expect, it, vi } from "vitest"

import { AnhaCart } from "@/components/anha-cart"
import { useCheckoutStore } from "@/lib/stores/checkout-store"

import commerce from "../../messages/vi/commerce.json"
import shop from "../../messages/vi/shop.json"
import { server } from "../mocks/server"
import { fireEvent, renderWithProviders, screen, waitFor } from "../test-utils"

const push = vi.hoisted(() => vi.fn())

vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ push }),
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
  push.mockReset()
  sessionStorage.clear()
  useCheckoutStore.setState({ source: null })
})

function WithMessages({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider
      locale="vi"
      messages={{ ...commerce, ...shop }}
      timeZone="Asia/Ho_Chi_Minh"
    >
      {children}
    </NextIntlClientProvider>
  )
}

function line(itemId: string, name: string, extra: Record<string, unknown>) {
  return {
    itemId,
    productId: `p${itemId}`,
    productCode: `SP${itemId}`,
    variantId: `v${itemId}`,
    name,
    variantName: "Vải lanh",
    imageUrl: null,
    quantity: 1,
    price: "100000",
    basePrice: "100000",
    lineTotal: "100000",
    stock: 5,
    status: "ConHang",
    addedAt: "2026-11-29T00:00:00.000Z",
    ...extra,
  }
}

const cart = {
  itemCount: 3,
  totalQuantity: 4,
  groups: [
    {
      storeId: "1",
      storeCode: "CH1",
      storeName: "Nhà Gỗ",
      items: [
        line("11", "Ghế bành Ôm", { price: "4990000", lineTotal: "4990000" }),
        line("12", "Bàn trà", { quantity: 2, lineTotal: "200000" }),
        line("13", "Kệ sách", { status: "HetHang", stock: 0 }),
      ],
    },
  ],
}

function renderCart() {
  server.use(
    http.get(`${API}/products/recommendations`, () =>
      HttpResponse.json({ items: [] })
    )
  )
  return renderWithProviders(
    <WithMessages>
      <AnhaCart />
    </WithMessages>
  )
}

it("chọn cả cửa hàng (bỏ dòng hết hàng) rồi chuyển itemId sang đặt hàng", async () => {
  server.use(http.get(`${API}/cart`, () => HttpResponse.json(cart)))
  renderCart()

  expect(
    await screen.findByRole("button", { name: "Tiếp tục đặt hàng" })
  ).toBeDisabled()
  expect(screen.getByRole("checkbox", { name: "Chọn Kệ sách" })).toBeDisabled()
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Chọn tất cả sản phẩm của Nhà Gỗ" })
  )
  expect(screen.getByText("Tiền hàng · 2 sản phẩm")).toBeInTheDocument()
  // Liên kết sản phẩm/gian hàng dùng slug + mã, không dùng id.
  expect(screen.getByRole("link", { name: "Ghế bành Ôm" })).toHaveAttribute(
    "href",
    "/products/ghe-banh-om-SP11"
  )
  expect(screen.getByRole("link", { name: "Nhà Gỗ" })).toHaveAttribute(
    "href",
    "/stores/nha-go-CH1"
  )
  const next = screen.getByRole("button", { name: "Tiếp tục đặt hàng" })
  await waitFor(() => expect(next).toBeEnabled())
  fireEvent.click(next)
  // Dòng đã chọn đi qua store phiên; URL đặt hàng không chứa id.
  expect(push).toHaveBeenCalledWith("/checkout")
  expect(useCheckoutStore.getState().source).toEqual({
    kind: "cart",
    cartItemIds: ["11", "12"],
  })
})

it("đổi số lượng bằng PATCH và hiển thị giỏ mới trả về", async () => {
  let body: unknown
  server.use(
    http.get(`${API}/cart`, () => HttpResponse.json(cart)),
    http.patch(`${API}/cart/items/12`, async ({ request }) => {
      body = await request.json()
      const updated = structuredClone(cart)
      updated.groups[0]!.items[1]!.quantity = 3
      updated.groups[0]!.items[1]!.lineTotal = "300000"
      return HttpResponse.json(updated)
    })
  )
  renderCart()

  fireEvent.click(
    await screen.findByRole("button", { name: "Tăng số lượng Bàn trà" })
  )
  await waitFor(() => expect(body).toEqual({ quantity: 3 }))
  expect(await screen.findByText("3")).toBeInTheDocument()
})

it("báo API chưa mở khi GET /cart trả 404", async () => {
  server.use(
    http.get(`${API}/cart`, () => new HttpResponse(null, { status: 404 }))
  )
  renderCart()
  expect(
    await screen.findByText("API nghiệp vụ chưa được mở.")
  ).toBeInTheDocument()
})

it("hiển thị giỏ trống", async () => {
  server.use(
    http.get(`${API}/cart`, () =>
      HttpResponse.json({ groups: [], itemCount: 0, totalQuantity: 0 })
    )
  )
  renderCart()
  expect(
    await screen.findByText("Giỏ hàng của bạn đang trống.")
  ).toBeInTheDocument()
})
