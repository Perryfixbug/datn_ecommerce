import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"

import { ShopPagination } from "@/components/shop/shop-pagination"

import base from "../../messages/vi.json"
import shop from "../../messages/vi/shop.json"
import { render, screen } from "../test-utils"

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    ...rest
  }: {
    href: { pathname: string; query: Record<string, string> }
    children: ReactNode
  }) => (
    <a href={`${href.pathname}?${new URLSearchParams(href.query)}`} {...rest}>
      {children}
    </a>
  ),
}))

function view(current: number, totalPages: number) {
  return render(
    <NextIntlClientProvider locale="vi" messages={{ ...base, ...shop }}>
      <ShopPagination
        current={current}
        totalPages={totalPages}
        query={{ q: "ghế" }}
      />
    </NextIntlClientProvider>
  )
}

describe("thanh phân trang tìm kiếm", () => {
  it("ẩn khi chỉ có một trang", () => {
    view(1, 1)
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument()
  })

  it("hiện 1 2 3 … và hai trang cuối, giữ bộ lọc trên liên kết", () => {
    view(1, 10)
    const nav = screen.getByRole("navigation", { name: "Phân trang" })
    expect(nav).toHaveTextContent("123…910")
    expect(screen.getByText("1")).toHaveAttribute("aria-current", "page")
    expect(screen.getByRole("link", { name: "Trang 2" })).toHaveAttribute(
      "href",
      "/search?q=gh%E1%BA%BF&page=2"
    )
    expect(screen.getByRole("link", { name: "Trang sau" })).toHaveAttribute(
      "href",
      "/search?q=gh%E1%BA%BF&page=2"
    )
    expect(
      screen.queryByRole("link", { name: "Trang trước" })
    ).not.toBeInTheDocument()
  })

  it("trang trước của trang 2 bỏ tham số page", () => {
    view(2, 10)
    expect(screen.getByRole("link", { name: "Trang trước" })).toHaveAttribute(
      "href",
      "/search?q=gh%E1%BA%BF"
    )
  })
})
