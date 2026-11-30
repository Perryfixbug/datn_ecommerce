import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { afterEach, expect, it, vi } from "vitest"

import { ShopProductCard } from "@/components/shop/shop-product-card"
import type { ProductCard } from "@/components/shop/shop-types"
import { useCheckoutStore } from "@/lib/stores/checkout-store"

import shop from "../../messages/vi/shop.json"
import { server } from "../mocks/server"
import { fireEvent, renderWithProviders, screen, waitFor } from "../test-utils"

const { push } = vi.hoisted(() => ({ push: vi.fn() }))

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    ...props
  }: {
    href: string
    children: ReactNode
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn() }),
}))

afterEach(() => {
  push.mockReset()
  sessionStorage.clear()
  useCheckoutStore.setState({ source: null })
})

const API = "http://localhost:3000/api/v1"

const card = {
  productId: "100",
  code: "SPGBO1",
  name: "Ghế bành Ôm",
  storeName: "Nhà Gỗ",
  price: "4990000",
  image: null,
  ratingAverage: null,
  reviewCount: 0,
  soldCount: 3,
  provinceName: null,
  inStock: true,
} as unknown as ProductCard

const variant = (variantId: string, name: string, stock: number) => ({
  variantId,
  name,
  attributes: "",
  price: "4990000",
  stock,
  imageUrl: null,
  wholesaleTiers: [],
})

const detail = {
  productId: "100",
  name: "Ghế bành Ôm",
  price: "4990000",
  variants: [variant("1001", "Be", 0), variant("1002", "Xanh rêu", 4)],
}

function renderCard() {
  server.use(http.get(`${API}/products/100`, () => HttpResponse.json(detail)))
  renderWithProviders(
    <NextIntlClientProvider locale="vi" messages={shop}>
      <ShopProductCard product={card} />
    </NextIntlClientProvider>
  )
}

it("bấm vào thẻ (kể cả vùng phủ) dẫn tới chi tiết sản phẩm", () => {
  renderCard()
  expect(screen.getByRole("link", { name: "Ghế bành Ôm" })).toHaveAttribute(
    "href",
    "/products/ghe-banh-om-SPGBO1"
  )
})

it("Mua ngay: chọn phân loại rồi chuyển tới thanh toán", async () => {
  renderCard()
  fireEvent.click(screen.getByRole("button", { name: "Mua ngay" }))

  // Chọn sẵn biến thể còn hàng đầu tiên.
  const green = await screen.findByRole("button", { name: "Xanh rêu" })
  expect(green).toHaveAttribute("aria-pressed", "true")
  fireEvent.click(screen.getByRole("button", { name: "Tăng số lượng" }))
  const dialog = screen.getByRole("dialog")
  fireEvent.click(
    [...dialog.querySelectorAll("button[type=submit]")][0] as HTMLElement
  )

  // Lựa chọn mua ngay nằm trong store phiên, URL chỉ là /checkout.
  expect(push).toHaveBeenCalledWith("/checkout")
  expect(useCheckoutStore.getState().source).toEqual({
    kind: "buyNow",
    productId: "100",
    variantId: "1002",
    quantity: 2,
  })
})

it("Thêm vào giỏ: thêm biến thể đã chọn, đóng hộp và ở lại trang", async () => {
  let body: unknown
  server.use(
    http.post(`${API}/cart/items`, async ({ request }) => {
      body = await request.json()
      return HttpResponse.json({ itemCount: 1, totalQuantity: 1, groups: [] })
    })
  )
  renderCard()
  fireEvent.click(screen.getByRole("button", { name: "Thêm vào giỏ hàng" }))
  await screen.findByRole("button", { name: "Xanh rêu" })
  const dialog = screen.getByRole("dialog")
  fireEvent.click(
    [...dialog.querySelectorAll("button[type=submit]")][0] as HTMLElement
  )

  await waitFor(() =>
    expect(body).toEqual({ productId: "100", variantId: "1002", quantity: 1 })
  )
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  expect(push).not.toHaveBeenCalled()
})
