import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import {
  ChatMarkdown,
  stripChatMarkdown,
} from "@/components/chatbot/chatbot-markdown"

function html(text: string) {
  const { container } = render(
    <p>
      <ChatMarkdown text={text} />
    </p>
  )
  return container.firstElementChild?.innerHTML
}

describe("ChatMarkdown", () => {
  it("hiển thị chữ đậm thay vì dấu sao thô", () => {
    expect(html("tạo ra **1 đơn hàng chính** và **3 đơn con**")).toBe(
      "tạo ra <strong>1 đơn hàng chính</strong> và <strong>3 đơn con</strong>"
    )
  })

  it("hỗ trợ __đậm__ và *nghiêng*", () => {
    expect(html("__Lưu ý__: *chỉ áp dụng* cho đơn đã giao")).toBe(
      "<strong>Lưu ý</strong>: <em>chỉ áp dụng</em> cho đơn đã giao"
    )
  })

  it("đổi gạch đầu dòng * thành - và giữ xuống dòng", () => {
    expect(html("Các mẫu:\n* Sofa **Lụa**\n  * phụ")).toBe(
      "Các mẫu:\n- Sofa <strong>Lụa</strong>\n  - phụ"
    )
  })

  it("hiển thị tiêu đề # thành chữ đậm", () => {
    expect(html("## Chính sách\nNội dung")).toBe(
      "<strong>Chính sách</strong>\nNội dung"
    )
  })

  it("không coi dấu sao lẻ hoặc phép nhân là định dạng", () => {
    expect(html("280 * 180 cm, giá 5*")).toBe("280 * 180 cm, giá 5*")
  })

  it("thoát HTML trong nội dung", () => {
    expect(html("**<b>x</b>**")).toBe("<strong>&lt;b&gt;x&lt;/b&gt;</strong>")
  })
})

describe("stripChatMarkdown", () => {
  it("bỏ ký hiệu markdown cho bản xem trước", () => {
    expect(stripChatMarkdown("# Tiêu đề\n* **Đậm** và *nghiêng*")).toBe(
      "Tiêu đề\n- Đậm và nghiêng"
    )
  })
})
