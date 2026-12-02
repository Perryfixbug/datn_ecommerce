import { render, screen } from "@testing-library/react"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { useHydrated } from "@/components/account/use-hydrated"
import { routing } from "@/i18n/routing"

function Probe() {
  return <span>{useHydrated() ? "client" : "server"}</span>
}

// Hồi quy (luồng người mua 02/12/2026): trang hồ sơ lệch hydration vì phần
// thân stream sau, lúc hydrate cache đã có dữ liệu. Khối dữ liệu phải hydrate
// bằng đúng skeleton server rồi mới hiện dữ liệu.
describe("useHydrated", () => {
  it("server render luôn trả false", () => {
    expect(renderToString(<Probe />)).toContain("server")
  })

  it("sau khi mount ở client trả true", () => {
    render(<Probe />)
    expect(screen.getByText("client")).toBeInTheDocument()
  })
})

// Hồi quy: trình duyệt tiếng Anh bị chuyển sang /en khi mở URL không tiền tố.
it("URL không tiền tố luôn là tiếng Việt, không tự nhận theo trình duyệt", () => {
  expect(routing.defaultLocale).toBe("vi")
  expect(routing.localeDetection).toBe(false)
})
