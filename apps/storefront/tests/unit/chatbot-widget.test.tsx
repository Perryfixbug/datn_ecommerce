import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ChatbotWidget } from "@/components/chatbot/chatbot-widget"

import base from "../../messages/vi.json"
import chatbot from "../../messages/vi/chatbot.json"
import { act, fireEvent, render, screen } from "../test-utils"

type Options = {
  mutation: {
    onSuccess: (reply: unknown) => void
    onError: (error: unknown) => void
  }
}
const state = vi.hoisted(() => ({
  options: null as Options | null,
  mutate: vi.fn(),
  isPending: false,
}))
vi.mock("@shared/api-client/shop", () => ({
  useShopChatbotAsk: (options: Options) => {
    state.options = options
    return { mutate: state.mutate, isPending: state.isPending }
  },
}))
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  usePathname: () => "/search",
}))

const product = {
  productId: "101",
  code: "SPSOFA1",
  name: "Sofa vải xám",
  image: null,
  price: "4500000",
  maxPrice: "4500000",
  inStock: true,
  storeId: "10",
  storeCode: "CHANHA1",
  storeName: "Nội thất Anhà",
  provinceName: "Hà Nội",
  ratingAverage: 4.5,
  reviewCount: 12,
  soldCount: 30,
}

function view(userId: string | null) {
  return render(
    <NextIntlClientProvider
      locale="vi"
      messages={{ ...base, ...chatbot }}
      timeZone="Asia/Ho_Chi_Minh"
    >
      <ChatbotWidget userId={userId} />
    </NextIntlClientProvider>
  )
}

function openPanel() {
  fireEvent.click(screen.getByRole("button", { name: "Mở trợ lý Anhà" }))
}

function ask(text: string) {
  fireEvent.change(screen.getByRole("textbox", { name: "Nhập câu hỏi…" }), {
    target: { value: text },
  })
  fireEvent.click(screen.getByRole("button", { name: "Gửi" }))
}

describe("ChatbotWidget", () => {
  beforeEach(() => {
    state.mutate.mockReset()
    state.isPending = false
    sessionStorage.clear()
    Element.prototype.scrollIntoView ??= () => {}
  })

  it("mở khung, luôn hiện thông báo Gemini gói miễn phí", () => {
    view("2")
    expect(screen.queryByRole("region")).toBeNull()
    openPanel()
    expect(
      screen.getByRole("region", { name: "Trợ lý Anhà" })
    ).toBeInTheDocument()
    expect(screen.getByText(/Gemini API gói miễn phí/)).toBeInTheDocument()
    expect(screen.getByText(/Google có thể dùng nội dung/)).toBeInTheDocument()
    expect(document.querySelector("form")).toHaveAttribute("method", "post")
  })

  it("chưa đăng nhập thì mời đăng nhập, không có ô nhập", () => {
    view(null)
    openPanel()
    expect(screen.queryByRole("textbox")).toBeNull()
    expect(screen.getByRole("link", { name: "Đăng nhập" })).toHaveAttribute(
      "href",
      "/login?next=%2Fsearch"
    )
  })

  it("gửi câu hỏi kèm lịch sử và hiện câu trả lời với thẻ sản phẩm", () => {
    view("2")
    openPanel()
    const send = screen.getByRole("button", { name: "Gửi" })
    expect(send).toBeDisabled()
    ask("  Tư vấn sofa  ")
    expect(state.mutate).toHaveBeenLastCalledWith({
      data: { message: "Tư vấn sofa" },
    })
    expect(screen.getByText("Tư vấn sofa")).toBeInTheDocument()

    act(() =>
      state.options!.mutation.onSuccess({
        reply: "Bạn xem [SPSOFA1] nhé.",
        products: [product],
      })
    )
    expect(screen.getByText("Bạn xem [SPSOFA1] nhé.")).toBeInTheDocument()
    const link = screen.getByRole("link", { name: /Sofa vải xám/ })
    expect(link).toHaveAttribute("href", "/products/sofa-vai-xam-SPSOFA1")
    expect(link).toHaveTextContent("4.500.000")

    ask("Còn màu khác không?")
    expect(state.mutate).toHaveBeenLastCalledWith({
      data: {
        message: "Còn màu khác không?",
        history: [
          { role: "user", text: "Tư vấn sofa" },
          { role: "model", text: "Bạn xem [SPSOFA1] nhé." },
        ],
      },
    })
    // Lưu theo tài khoản để không mất khi chuyển trang.
    expect(JSON.parse(sessionStorage.getItem("anha-chatbot:2")!)).toHaveLength(
      3
    )
  })

  it("Enter gửi, Shift+Enter xuống dòng", () => {
    view("2")
    openPanel()
    const box = screen.getByRole("textbox", { name: "Nhập câu hỏi…" })
    fireEvent.change(box, { target: { value: "Chào" } })
    fireEvent.keyDown(box, { key: "Enter", shiftKey: true })
    expect(state.mutate).not.toHaveBeenCalled()
    fireEvent.keyDown(box, { key: "Enter" })
    expect(state.mutate).toHaveBeenCalledTimes(1)
  })

  it("báo lỗi theo mã và xóa được cuộc trò chuyện", () => {
    sessionStorage.setItem(
      "anha-chatbot:2",
      JSON.stringify([{ id: "a", role: "user", text: "Cũ", products: [] }])
    )
    view("2")
    openPanel()
    expect(screen.getByText("Cũ")).toBeInTheDocument()
    ask("Chào")
    act(() =>
      state.options!.mutation.onError({
        isAxiosError: true,
        response: {
          status: 429,
          data: { error: { code: "CHATBOT_RATE_LIMITED", message: "x" } },
        },
      })
    )
    expect(screen.getByRole("alert")).toHaveTextContent("hết lượt hôm nay")
    fireEvent.click(screen.getByRole("button", { name: "Xóa cuộc trò chuyện" }))
    expect(screen.queryByText("Cũ")).toBeNull()
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("đang chờ trả lời thì hiện trạng thái và khóa nút gửi", () => {
    state.isPending = true
    view("2")
    openPanel()
    expect(screen.getByText("Đang trả lời…")).toBeInTheDocument()
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "A" } })
    expect(screen.getByRole("button", { name: "Gửi" })).toBeDisabled()
  })
})
