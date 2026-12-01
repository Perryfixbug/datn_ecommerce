import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import { expect, it, vi } from "vitest"

import { PlatformCategoryPicker } from "@/components/seller-catalog/platform-category-picker"

import catalog from "../../messages/vi/sellerCatalog.json"
import { server } from "../mocks/server"
import { fireEvent, renderWithProviders, screen } from "../test-utils"

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}))

const categories = [
  { categoryId: "1", parentId: null, name: "Phòng khách" },
  { categoryId: "11", parentId: "1", name: "Sofa" },
  { categoryId: "2", parentId: null, name: "Phòng ngủ" },
  { categoryId: "21", parentId: "2", name: "Tủ đầu giường" },
]

function renderPicker(value = "", onChange = vi.fn()) {
  server.use(
    http.get("http://localhost:3000/api/v1/categories", () =>
      HttpResponse.json({ items: categories })
    )
  )
  renderWithProviders(
    <NextIntlClientProvider locale="vi" messages={catalog}>
      <PlatformCategoryPicker
        id="product-category"
        value={value}
        onChange={onChange}
      />
    </NextIntlClientProvider>
  )
  return onChange
}

// Hồi quy (checklist 01/12/2026): gắn danh mục sàn bằng ô chọn có tìm kiếm,
// không bắt người bán nhập mã danh mục.
it("tìm không dấu theo tên và chọn danh mục trả về categoryId", async () => {
  const onChange = renderPicker()
  const input = screen.getByRole("combobox")

  fireEvent.focus(input)
  expect(
    await screen.findByRole("option", { name: "Phòng khách › Sofa" })
  ).toBeInTheDocument()

  fireEvent.change(input, { target: { value: "tu dau" } })
  expect(screen.getAllByRole("option")).toHaveLength(1)
  fireEvent.click(
    screen.getByRole("option", { name: "Phòng ngủ › Tủ đầu giường" })
  )
  expect(onChange).toHaveBeenCalledWith("21")
})

it("hiện đường dẫn danh mục đã chọn và chọn được bằng bàn phím", async () => {
  const onChange = renderPicker("11")
  const input = screen.getByRole("combobox")
  expect(await screen.findByDisplayValue("Phòng khách › Sofa")).toBe(input)

  fireEvent.focus(input)
  fireEvent.change(input, { target: { value: "phong ngu" } })
  fireEvent.keyDown(input, { key: "ArrowDown" })
  fireEvent.keyDown(input, { key: "Enter" })
  expect(onChange).toHaveBeenCalledWith("21")
})
