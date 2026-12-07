import { NextIntlClientProvider } from "next-intl"
import { expect, it } from "vitest"
import {
  isLongDescription,
  ProductDescription,
} from "@/components/shop/product-description"

import shop from "../../messages/vi/shop.json"
import { fireEvent, render, screen } from "../test-utils"

function renderDescription(text: string | null) {
  return render(
    <NextIntlClientProvider locale="vi" messages={shop}>
      <ProductDescription text={text} />
    </NextIntlClientProvider>
  )
}

it("coi mô tả dài theo số ký tự hoặc số dòng", () => {
  expect(isLongDescription("Ghế gỗ sồi")).toBe(false)
  expect(isLongDescription("a".repeat(301))).toBe(true)
  expect(isLongDescription("1\n2\n3\n4\n5\n6\n7")).toBe(true)
})

it("mô tả ngắn hiện đủ, không có nút xem thêm", () => {
  renderDescription("Ghế gỗ sồi")
  expect(screen.getByText("Ghế gỗ sồi")).toBeInTheDocument()
  expect(screen.queryByRole("button")).not.toBeInTheDocument()
})

it("mô tả dài thu gọn, bấm xem thêm rồi thu gọn lại", () => {
  const text = "Mô tả dài. ".repeat(40)
  renderDescription(text)
  const body = screen.getByText(text.trim(), { normalizer: (s) => s.trim() })
  expect(body).toHaveClass("line-clamp-6")
  const button = screen.getByRole("button", { name: "Xem thêm" })
  expect(button).toHaveAttribute("aria-expanded", "false")
  fireEvent.click(button)
  expect(body).not.toHaveClass("line-clamp-6")
  fireEvent.click(screen.getByRole("button", { name: "Thu gọn" }))
  expect(body).toHaveClass("line-clamp-6")
})

it("không có mô tả thì hiện chưa có mô tả", () => {
  renderDescription(null)
  expect(screen.getByText("Chưa có mô tả.")).toBeInTheDocument()
})
