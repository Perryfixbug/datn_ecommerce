import { fireEvent, render, screen } from "@testing-library/react"
import { beforeAll, expect, it, vi } from "vitest"

import { AnhaSelect } from "@shared/ui/components/anha-select"

// Radix Select cần vài API con trỏ/cuộn mà jsdom chưa có.
beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.releasePointerCapture ??= () => undefined
  Element.prototype.scrollIntoView ??= () => undefined
})

const options = [
  { value: "", label: "Tất cả loại" },
  { value: "NapTien", label: "Nạp tiền" },
  { value: "HoanTien", label: "Hoàn tiền" },
]

function open(name: string) {
  const trigger = screen.getByRole("combobox", { name })
  fireEvent.keyDown(trigger, { key: "Enter" })
}

it("hiện mục giá trị rỗng ('Tất cả') và trả về chuỗi rỗng khi chọn lại", () => {
  const onValueChange = vi.fn()
  render(
    <AnhaSelect
      aria-label="Loại giao dịch"
      value="NapTien"
      options={options}
      onValueChange={onValueChange}
    />
  )
  expect(
    screen.getByRole("combobox", { name: "Loại giao dịch" })
  ).toHaveTextContent("Nạp tiền")

  open("Loại giao dịch")
  fireEvent.click(screen.getByRole("option", { name: "Tất cả loại" }))
  expect(onValueChange).toHaveBeenCalledWith("")
})

it("không kiểm soát: gửi giá trị đã chọn qua input ẩn theo `name`", () => {
  const { container } = render(
    <form>
      <AnhaSelect
        aria-label="Thanh toán"
        name="payment"
        defaultValue=""
        options={options}
      />
    </form>
  )
  const hidden = () =>
    container.querySelector<HTMLInputElement>('input[name="payment"]')!
  expect(hidden().value).toBe("")

  open("Thanh toán")
  fireEvent.click(screen.getByRole("option", { name: "Hoàn tiền" }))
  expect(hidden().value).toBe("HoanTien")
})

it("hiện placeholder khi chưa chọn và không có mục rỗng", () => {
  render(
    <AnhaSelect
      aria-label="Tỉnh/thành"
      value=""
      placeholder="Chọn tỉnh/thành"
      options={options.slice(1)}
    />
  )
  expect(
    screen.getByRole("combobox", { name: "Tỉnh/thành" })
  ).toHaveTextContent("Chọn tỉnh/thành")
})
