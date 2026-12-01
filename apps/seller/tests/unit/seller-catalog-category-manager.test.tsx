import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import { expect, it, vi } from "vitest"

import { CategoryManager } from "@/components/seller-catalog/category-manager"

import catalog from "../../messages/vi/sellerCatalog.json"
import { server } from "../mocks/server"
import {
  fireEvent,
  renderWithProviders,
  screen,
  waitFor,
  within,
} from "../test-utils"

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/",
}))

const base = "http://localhost:3000/api/v1/seller/stores/10"
const categories = [
  {
    categoryId: "1",
    parentId: null,
    name: "Phòng khách",
    productCount: 2,
    productIds: ["100", "101"],
  },
  {
    categoryId: "2",
    parentId: "1",
    name: "Sofa",
    productCount: 1,
    productIds: ["101"],
  },
]
const product = (productId: string, name: string) => ({
  productId,
  name,
  categoryId: "5",
  code: null,
  price: "1000000",
  stock: 3,
  variantCount: 1,
  status: "Hien",
  moderationStatus: "DaDuyet",
})
const products = [
  product("102", "Bàn trà"),
  product("101", "Sofa da"),
  product("100", "Ghế bành"),
]

function renderManager() {
  const updates: unknown[] = []
  server.use(
    http.get(`${base}/catalog/categories`, () =>
      HttpResponse.json({ items: categories })
    ),
    http.get(`${base}/products`, () =>
      HttpResponse.json({ items: products, nextCursor: null })
    ),
    http.patch(`${base}/catalog/categories/:id`, async ({ request }) => {
      const body = await request.json()
      updates.push(body)
      return HttpResponse.json({
        ...categories[1],
        productIds: ["101", "102"],
        productCount: 2,
      })
    })
  )
  renderWithProviders(
    <NextIntlClientProvider locale="vi" messages={catalog}>
      <CategoryManager storeId="10" />
    </NextIntlClientProvider>
  )
  return updates
}

it("cây danh mục ghi rõ số sản phẩm của từng danh mục", async () => {
  renderManager()
  expect(await screen.findByText("2 sản phẩm")).toBeInTheDocument()
  expect(screen.getByText("1 sản phẩm")).toBeInTheDocument()
})

it("mở danh mục con hiện ngay sản phẩm đang có, nhắc quy tắc cha và gửi đủ danh sách", async () => {
  const updates = renderManager()
  fireEvent.click(await screen.findByRole("button", { name: /^Sofa/ }))

  const current = await screen.findByRole("list", {
    name: "Đang có trong danh mục (1)",
  })
  expect(await within(current).findByText("Sofa da")).toBeInTheDocument()
  expect(
    screen.getByText(
      "Sản phẩm thêm vào đây cũng được thêm vào danh mục cha «Phòng khách»."
    )
  ).toBeInTheDocument()
  expect(screen.getByRole("checkbox", { name: /Sofa da/ })).toBeChecked()
  expect(screen.getByRole("checkbox", { name: /Bàn trà/ })).not.toBeChecked()

  fireEvent.click(screen.getByRole("checkbox", { name: /Bàn trà/ }))
  expect(
    await screen.findByRole("list", { name: "Đang có trong danh mục (2)" })
  ).toBeInTheDocument()
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

  await waitFor(() => expect(updates).toHaveLength(1))
  expect(updates[0]).toEqual({
    name: "Sofa",
    parentId: "1",
    productIds: ["101", "102"],
  })
})

it("đổi tên không gửi lại sản phẩm; danh mục cha nhắc việc gỡ cả ở danh mục con", async () => {
  const updates = renderManager()
  fireEvent.click(await screen.findByRole("button", { name: /^Phòng khách/ }))

  const current = await screen.findByRole("list", {
    name: "Đang có trong danh mục (2)",
  })
  expect(await within(current).findByText("Ghế bành")).toBeInTheDocument()
  expect(within(current).getByText("Sofa da")).toBeInTheDocument()
  expect(
    screen.getByText(
      "Bỏ sản phẩm khỏi danh mục cha cũng bỏ khỏi các danh mục con."
    )
  ).toBeInTheDocument()

  fireEvent.click(
    screen.getByRole("button", { name: "Bỏ Ghế bành khỏi danh mục" })
  )
  expect(screen.getByRole("checkbox", { name: /Ghế bành/ })).not.toBeChecked()
  fireEvent.click(screen.getByRole("checkbox", { name: /Ghế bành/ }))
  fireEvent.change(screen.getByLabelText(/Tên danh mục/), {
    target: { value: "Phòng khách lớn" },
  })
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

  await waitFor(() => expect(updates).toHaveLength(1))
  expect(updates[0]).toEqual({ name: "Phòng khách lớn", parentId: null })
})
