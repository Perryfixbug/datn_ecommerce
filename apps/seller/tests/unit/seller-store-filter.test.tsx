import { fireEvent, waitFor } from "@testing-library/react"
import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import {
  SelectedStoreProvider,
  useSelectedStoreId,
} from "@/components/seller/selected-store"
import { SellerSelectStore } from "@/components/seller/seller-query-state"
import { StoreFilter } from "@/components/seller/store-filter"
import {
  readSelectedStoreCookie,
  selectedStoreCookieString,
} from "@/lib/selected-store-cookie"

import seller from "../../messages/vi/seller.json"
import { server } from "../mocks/server"
import { renderWithProviders, screen } from "../test-utils"

const nav = vi.hoisted(() => ({
  replace: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
  search: { value: "" },
  pathname: { value: "/orders" },
}))

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(nav.search.value),
}))
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
  usePathname: () => nav.pathname.value,
  useRouter: () => ({
    replace: nav.replace,
    push: nav.push,
    refresh: nav.refresh,
  }),
}))

// Radix Select cần vài API con trỏ/cuộn mà jsdom chưa có.
beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.releasePointerCapture ??= () => undefined
  Element.prototype.scrollIntoView ??= () => undefined
})

afterEach(() => {
  nav.replace.mockReset()
  nav.push.mockReset()
  nav.refresh.mockReset()
  nav.search.value = ""
  nav.pathname.value = "/orders"
  document.cookie = selectedStoreCookieString(undefined)
})

function stores(items: { storeId: string; name: string }[]) {
  server.use(
    http.get("http://localhost:3000/api/v1/seller/stores", () =>
      HttpResponse.json({ items })
    )
  )
}

function CurrentStore() {
  return <output aria-label="current">{useSelectedStoreId() ?? "-"}</output>
}

function render(ui: ReactNode, initialStoreId?: string) {
  if (initialStoreId)
    document.cookie = selectedStoreCookieString(initialStoreId)
  return renderWithProviders(
    <NextIntlClientProvider locale="vi" messages={seller}>
      <SelectedStoreProvider initialStoreId={initialStoreId}>
        {ui}
        <CurrentStore />
      </SelectedStoreProvider>
    </NextIntlClientProvider>
  )
}

const two = [
  { storeId: "7", name: "Nội thất Ánh Dương" },
  { storeId: "8", name: "Gỗ Mộc Hà Nội" },
]

// Hook pre-push chạy nhiều bộ test song song trên máy ít RAM: chờ lâu hơn mặc
// định 1 giây để tránh lỗi chập chờn.
const WAIT = { timeout: 4000 }

const cookieStore = () => readSelectedStoreCookie(document.cookie)

describe(
  "cửa hàng đang chọn lưu trong cookie phiên",
  { timeout: 15_000 },
  () => {
    it("đổi cửa hàng: ghi cookie, giữ bộ lọc, bỏ con trỏ và không gắn ?store", async () => {
      stores(two)
      nav.search.value = "status=ChoXacNhan&cursor=abc"
      render(<StoreFilter />, "7")

      const trigger = await screen.findByRole(
        "combobox",
        { name: "Cửa hàng" },
        WAIT
      )
      expect(trigger).toHaveTextContent("Nội thất Ánh Dương")
      fireEvent.keyDown(trigger, { key: "Enter" })
      fireEvent.click(
        await screen.findByRole("option", { name: "Gỗ Mộc Hà Nội" }, WAIT)
      )

      expect(cookieStore()).toBe("8")
      expect(screen.getByLabelText("current")).toHaveTextContent("8")
      expect(nav.replace).toHaveBeenCalledWith({
        pathname: "/orders",
        query: { status: "ChoXacNhan" },
      })
      expect(nav.refresh).toHaveBeenCalled()
    })

    it("đổi cửa hàng ở trang chi tiết thì về trang danh sách của khu vực", async () => {
      stores(two)
      nav.pathname.value = "/orders/55"
      render(<StoreFilter />, "7")

      const trigger = await screen.findByRole(
        "combobox",
        { name: "Cửa hàng" },
        WAIT
      )
      fireEvent.keyDown(trigger, { key: "Enter" })
      fireEvent.click(
        await screen.findByRole("option", { name: "Gỗ Mộc Hà Nội" }, WAIT)
      )

      expect(nav.push).toHaveBeenCalledWith("/orders")
      expect(nav.replace).not.toHaveBeenCalled()
    })

    it("chưa chọn cửa hàng thì tự chọn cửa hàng đầu tiên và tải lại trang", async () => {
      stores(two)
      render(<SellerSelectStore />)

      await waitFor(() => expect(cookieStore()).toBe("7"), WAIT)
      expect(nav.refresh).toHaveBeenCalled()
      expect(nav.replace).not.toHaveBeenCalled()
    })

    it("cookie trỏ tới cửa hàng không còn thuộc tài khoản thì chọn lại", async () => {
      stores(two)
      render(<SellerSelectStore />, "99")

      await waitFor(() => expect(cookieStore()).toBe("7"), WAIT)
      expect(screen.getByLabelText("current")).toHaveTextContent("7")
    })

    it("chưa có cửa hàng nào thì dẫn sang Cửa hàng của tôi", async () => {
      stores([])
      render(<SellerSelectStore />)

      expect(
        await screen.findByRole("link", { name: "Cửa hàng của tôi" }, WAIT)
      ).toHaveAttribute("href", "/stores")
      expect(nav.refresh).not.toHaveBeenCalled()
      expect(cookieStore()).toBeUndefined()
    })

    it("đọc và ghi cookie chỉ nhận ID hợp lệ", () => {
      expect(readSelectedStoreCookie("a=1; anha-seller.store=12")).toBe("12")
      expect(readSelectedStoreCookie("anha-seller.store=abc")).toBeUndefined()
      expect(selectedStoreCookieString("5")).toBe(
        "anha-seller.store=5; Path=/; SameSite=Lax"
      )
      expect(selectedStoreCookieString(undefined)).toContain("Max-Age=0")
    })
  }
)
