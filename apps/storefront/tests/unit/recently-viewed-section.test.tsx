import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { afterEach, expect, it, vi } from "vitest"

// MSW đang không bắt request trong môi trường test; giả hàm lấy chi tiết sản phẩm.
const fetchDetail = vi.hoisted(() => vi.fn())
vi.mock("@shared/api-client/shop", () => ({
  getPublicProductsGetProductDetailQueryOptions: (productId: string) => ({
    queryKey: ["/api/v1/products", productId],
    queryFn: () => fetchDetail(productId),
  }),
}))
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}))

import {
  detailToCard,
  RecentlyViewedSection,
} from "@/components/shop/recently-viewed-section"
import { recentProductsCookie } from "@/lib/recent-products"

import shop from "../../messages/vi/shop.json"
import { renderWithProviders, screen, waitFor } from "../test-utils"

function detail(productId: string, name: string) {
  return {
    productId,
    code: `SP${productId}`,
    name,
    description: null,
    images: [`https://img.test/${productId}.jpg`],
    store: {
      storeId: "9",
      code: "CH9",
      name: "Nhà Gỗ",
      imageUrl: null,
      provinceName: "Hà Nội",
      ratingAverage: null,
      responseRate: null,
    },
    price: "1000000",
    maxPrice: "1200000",
    inStock: true,
    ratingAverage: 4.5,
    reviewCount: 2,
    soldCount: 3,
    tags: [],
    specifications: [],
    breadcrumb: [],
    variants: [],
  }
}

function renderSection(props: { excludeProductId?: string } = {}) {
  return renderWithProviders(
    <NextIntlClientProvider
      locale="vi"
      messages={shop}
      timeZone="Asia/Ho_Chi_Minh"
    >
      <RecentlyViewedSection {...props} />
    </NextIntlClientProvider>
  )
}

afterEach(() => {
  document.cookie = `${recentProductsCookie}=; Path=/; Max-Age=0`
  fetchDetail.mockReset()
})

it("hiện sản phẩm đã xem theo thứ tự, bỏ sản phẩm đang xem và sản phẩm đã ẩn", async () => {
  document.cookie = `${recentProductsCookie}=3%2C1%2C2%2C4; Path=/`
  fetchDetail.mockImplementation((id: string) =>
    id === "2"
      ? Promise.reject(new Error("404"))
      : Promise.resolve(detail(id, `Sản phẩm ${id}`))
  )
  renderSection({ excludeProductId: "1" })

  expect(
    await screen.findByRole("heading", { name: "Sản phẩm bạn đã xem" })
  ).toBeInTheDocument()
  await waitFor(() =>
    expect(
      screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)
    ).toEqual(["Sản phẩm 3", "Sản phẩm 4"])
  )
  expect(fetchDetail).not.toHaveBeenCalledWith("1")
})

it("ẩn cả mục khi chưa xem sản phẩm nào", async () => {
  renderSection()
  await Promise.resolve()
  expect(screen.queryByText("Sản phẩm bạn đã xem")).toBeNull()
  expect(fetchDetail).not.toHaveBeenCalled()
})

it("chuyển chi tiết sản phẩm thành thẻ với ảnh đầu và thông tin cửa hàng", () => {
  expect(detailToCard(detail("5", "Ghế"))).toMatchObject({
    productId: "5",
    code: "SP5",
    image: "https://img.test/5.jpg",
    storeCode: "CH9",
    storeName: "Nhà Gỗ",
    provinceName: "Hà Nội",
  })
  expect(detailToCard({ ...detail("6", "Bàn"), images: [] }).image).toBeNull()
})
