import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ShopSearchFilters } from "@/components/shop/shop-search-filters"
import { parseCatalogFilters } from "@/components/shop/shop-search-params"

import base from "../../messages/vi.json"
import shop from "../../messages/vi/shop.json"
import { act, render, screen } from "../test-utils"

type CategoriesQuery = {
  data?: {
    items: { categoryId: string; parentId: string | null; name: string }[]
  }
  isSuccess: boolean
  isError: boolean
}
const state = vi.hoisted(() => ({
  categories: { isSuccess: false, isError: false } as CategoriesQuery,
}))
vi.mock("@shared/api-client/shop", () => ({
  usePublicCategoriesListPublicCategories: () => state.categories,
  useBuyerLocationsListProvinces: () => ({
    data: { items: [] },
    isSuccess: true,
    isError: false,
  }),
}))
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))

const loaded: CategoriesQuery = {
  isSuccess: true,
  isError: false,
  data: {
    items: [
      { categoryId: "1", parentId: null, name: "Phòng khách" },
      { categoryId: "11", parentId: "1", name: "Sofa" },
      { categoryId: "2", parentId: null, name: "Phòng ngủ" },
    ],
  },
}

function view(query: Record<string, string>) {
  return (
    <NextIntlClientProvider
      locale="vi"
      messages={{ ...base, ...shop }}
      timeZone="Asia/Ho_Chi_Minh"
    >
      <ShopSearchFilters
        filters={parseCatalogFilters(query)}
        facets={{
          categories: [
            { categoryId: "1", count: 7 },
            { categoryId: "11", count: 3 },
          ],
        }}
      />
    </NextIntlClientProvider>
  )
}

describe("bộ lọc tìm kiếm", () => {
  beforeEach(() => {
    state.categories = { isSuccess: false, isError: false }
  })

  it("giữ phòng đang lọc trên URL khi danh mục tải xong sau lần hiển thị đầu", () => {
    const { rerender } = render(view({ "danh-muc": "phong-khach" }))
    state.categories = loaded
    act(() => rerender(view({ "danh-muc": "phong-khach" })))
    const [room, type] = screen.getAllByRole("combobox")
    expect(room).toHaveTextContent("Phòng khách (7)")
    expect(type).toBeEnabled()
    expect(type).toHaveTextContent("Tất cả loại")
  })

  it("chọn sẵn cả phòng và loại khi URL lọc loại sản phẩm", () => {
    state.categories = loaded
    render(view({ "danh-muc": "phong-khach.sofa" }))
    const [room, type] = screen.getAllByRole("combobox")
    expect(room).toHaveTextContent("Phòng khách (7)")
    expect(type).toHaveTextContent("Sofa (3)")
  })

  it("không còn bộ lọc theo số sao", () => {
    state.categories = loaded
    render(view({}))
    expect(screen.queryByText("Đánh giá")).not.toBeInTheDocument()
  })
})
