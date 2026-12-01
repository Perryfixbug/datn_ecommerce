import { render, screen } from "@testing-library/react"
import type { ReactElement } from "react"
import { describe, expect, it, vi } from "vitest"

import HomeLoading from "@/app/[locale]/(home)/loading"
import OrderDetailLoading from "@/app/[locale]/(buyer)/orders/[orderCode]/loading"
import OrdersLoading from "@/app/[locale]/(buyer)/orders/(list)/loading"
import CartLoading from "@/app/[locale]/cart/loading"

// loading.tsx là Server Component bất đồng bộ: thay `getTranslations` bằng bản
// trả khóa để kiểm tra nhãn ẩn mà không cần dựng provider next-intl.
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: string) => (key: string) =>
    `${namespace}.${key}`,
}))

async function renderLoading(component: () => Promise<ReactElement>) {
  return render(await component())
}

describe("khung chờ theo route", () => {
  it.each([
    ["trang chủ", HomeLoading, true],
    ["giỏ hàng", CartLoading, true],
    ["đơn hàng", OrdersLoading, false],
    ["chi tiết đơn theo mã", OrderDetailLoading, false],
  ])(
    "%s đánh dấu vùng đang tải kèm nhãn ẩn",
    async (_name, component, header) => {
      const { container } = await renderLoading(component)
      const label = screen.getByText("shop.state.loading")
      expect(label).toHaveClass("sr-only")
      const region = label.parentElement
      expect(region).toHaveAttribute("aria-busy", "true")
      expect(container.firstElementChild).toBe(region)
      // Route tự dựng AnhaStorefront phải vẽ cả đầu trang; route trong layout
      // (buyer) thì không, để đầu trang thật của layout không bị nhân đôi.
      expect(Boolean(region?.querySelector(".bg-\\[\\#fcf3e8\\]"))).toBe(header)
    }
  )
})
