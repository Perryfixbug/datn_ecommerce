import { fireEvent, waitFor } from "@testing-library/react"
import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { afterEach, beforeAll, expect, it, vi } from "vitest"

import { SellerSelectStore } from "@/components/seller/seller-query-state"
import { StoreFilter } from "@/components/seller/store-filter"

import seller from "../../messages/vi/seller.json"
import { server } from "../mocks/server"
import { renderWithProviders, screen } from "../test-utils"

const { replace, search } = vi.hoisted(() => ({
  replace: vi.fn(),
  search: { value: "" },
}))

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(search.value),
}))
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
  usePathname: () => "/orders",
  useRouter: () => ({ replace, push: vi.fn() }),
}))

// Radix Select cần vài API con trỏ/cuộn mà jsdom chưa có.
beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.releasePointerCapture ??= () => undefined
  Element.prototype.scrollIntoView ??= () => undefined
})

afterEach(() => {
  replace.mockReset()
  search.value = ""
})

function stores(items: { storeId: string; name: string }[]) {
  server.use(
    http.get("http://localhost:3000/api/v1/seller/stores", () =>
      HttpResponse.json({ items })
    )
  )
}

function render(ui: ReactNode) {
  return renderWithProviders(
    <NextIntlClientProvider locale="vi" messages={seller}>
      {ui}
    </NextIntlClientProvider>
  )
}

const two = [
  { storeId: "7", name: "Nội thất Ánh Dương" },
  { storeId: "8", name: "Gỗ Mộc Hà Nội" },
]

it("đổi cửa hàng ngay trên trang, giữ bộ lọc và bỏ con trỏ phân trang", async () => {
  stores(two)
  search.value = "store=7&status=ChoXacNhan&cursor=abc"
  render(<StoreFilter />)

  const trigger = await screen.findByRole("combobox", { name: "Cửa hàng" })
  expect(trigger).toHaveTextContent("Nội thất Ánh Dương")
  fireEvent.keyDown(trigger, { key: "Enter" })
  fireEvent.click(await screen.findByRole("option", { name: "Gỗ Mộc Hà Nội" }))

  expect(replace).toHaveBeenCalledWith({
    pathname: "/orders",
    query: { status: "ChoXacNhan", store: "8" },
  })
})

it("trang danh sách chưa có ?store= tự dùng cửa hàng đầu tiên", async () => {
  stores(two)
  search.value = "status=DangGiao"
  render(<SellerSelectStore />)

  await waitFor(() =>
    expect(replace).toHaveBeenCalledWith({
      pathname: "/orders",
      query: { status: "DangGiao", store: "7" },
    })
  )
})

it("trang chi tiết không tự chọn, chỉ hiện ô chọn cửa hàng", async () => {
  stores(two)
  render(<SellerSelectStore auto={false} />)

  expect(
    await screen.findByRole("combobox", { name: "Cửa hàng" })
  ).toBeInTheDocument()
  expect(replace).not.toHaveBeenCalled()
})

it("chưa có cửa hàng nào thì dẫn sang Cửa hàng của tôi", async () => {
  stores([])
  render(<SellerSelectStore />)

  expect(
    await screen.findByRole("link", { name: "Cửa hàng của tôi" })
  ).toHaveAttribute("href", "/stores")
  expect(replace).not.toHaveBeenCalled()
})
