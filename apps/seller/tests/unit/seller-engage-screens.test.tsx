import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { expect, it, vi } from "vitest"

import { SellerDisputeDetail } from "@/components/seller-engage/seller-dispute-detail"
import { SellerMessages } from "@/components/seller-engage/seller-messages"
import { SellerNotifications } from "@/components/seller-engage/seller-notifications"
import { SellerReviews } from "@/components/seller-engage/seller-reviews"

import seller from "../../messages/vi/seller.json"
import sellerEngage from "../../messages/vi/sellerEngage.json"
import { server } from "../mocks/server"
import {
  fireEvent,
  renderWithProviders,
  screen,
  waitFor,
  within,
} from "../test-utils"
import { mockUploads, uploadedUrl } from "../upload-mocks"

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    ...props
  }: {
    href: string | { pathname: string; query?: Record<string, string> }
    children: ReactNode
  }) => (
    <a
      href={
        typeof href === "string"
          ? href
          : `${href.pathname}?${new URLSearchParams(href.query)}`
      }
      {...props}
    >
      {children}
    </a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/",
}))

// Đường dẫn có dấu ":" (ID tổng hợp) dùng RegExp vì MSW coi ":x" là tham số.
const API = "http://localhost:3000/api/v1/seller"

function render(ui: ReactNode) {
  return renderWithProviders(
    <NextIntlClientProvider
      locale="vi"
      messages={{ ...seller, ...sellerEngage }}
      timeZone="Asia/Ho_Chi_Minh"
    >
      {ui}
    </NextIntlClientProvider>
  )
}

const notOpen = () =>
  HttpResponse.json(
    { error: { code: "NOT_FOUND", message: "Not found" } },
    { status: 404 }
  )

const breakdown = { one: 0, two: 0, three: 0, four: 1, five: 1 }

function review(replied: boolean) {
  return {
    reviewId: "product:41:7:301",
    kind: "product",
    orderId: "41",
    orderCode: "DHS01",
    productId: "30",
    productName: "Ghế bành Ôm",
    variantName: "Vải bố kem",
    rating: 4,
    content: "Ghế đẹp, giao nhanh",
    imageUrls: [],
    buyerName: "Minh Anh",
    createdAt: "2026-11-24T03:42:00.000Z",
    reply: replied
      ? { content: "Cảm ơn bạn", repliedAt: "2026-11-25T03:42:00.000Z" }
      : null,
  }
}

it("đánh giá: hiển thị sản phẩm, phân loại và phản hồi một lần", async () => {
  let replied = false
  let body: unknown
  server.use(
    http.get(`${API}/stores/7/reviews`, () =>
      HttpResponse.json({
        items: [review(replied)],
        nextCursor: null,
        total: 1,
        unrepliedCount: replied ? 0 : 1,
        summary: { average: 4.5, total: 2, breakdown },
      })
    ),
    http.post(
      /\/stores\/7\/reviews\/product:41:7:301\/reply$/,
      async ({ request }) => {
        body = await request.json()
        replied = true
        return HttpResponse.json(review(true), { status: 201 })
      }
    )
  )
  render(<SellerReviews storeId="7" filters={{}} />)

  expect(
    await screen.findByRole("button", {
      name: "Lọc theo sản phẩm Ghế bành Ôm",
    })
  ).toBeInTheDocument()
  expect(screen.getByText("Phân loại: Vải bố kem")).toBeInTheDocument()
  expect(screen.getByText("Chưa phản hồi", { selector: "span" })).toBeVisible()

  fireEvent.click(screen.getByRole("button", { name: "Phản hồi" }))
  fireEvent.click(screen.getByRole("button", { name: "Gửi phản hồi" }))
  expect(
    screen.getByText("Vui lòng nhập nội dung phản hồi.")
  ).toBeInTheDocument()
  expect(body).toBeUndefined()

  fireEvent.change(screen.getByLabelText("Phản hồi đánh giá"), {
    target: { value: "  Cảm ơn bạn  " },
  })
  fireEvent.click(screen.getByRole("button", { name: "Gửi phản hồi" }))

  expect(await screen.findByText("Cảm ơn bạn")).toBeInTheDocument()
  expect(body).toEqual({ content: "Cảm ơn bạn" })
  expect(screen.queryByRole("button", { name: "Phản hồi" })).toBeNull()
})

it("đánh giá: API chưa mở hiển thị thông báo, không có nút thử lại", async () => {
  server.use(http.get(`${API}/stores/7/reviews`, notOpen))
  render(<SellerReviews storeId="7" filters={{}} />)
  expect(
    await screen.findByText("API nghiệp vụ chưa được mở.")
  ).toBeInTheDocument()
  expect(screen.queryByRole("button", { name: "Thử lại" })).toBeNull()
})

it("tin nhắn: tỷ lệ phản hồi, đánh dấu đã đọc, gửi tin và lưu trả lời tự động", async () => {
  let readCalls = 0
  let sent: unknown
  let autoReply: unknown
  const messages = [
    {
      messageId: "2",
      sender: "NguoiMua",
      content: "Còn hàng không shop?",
      automatic: false,
      read: false,
      sentAt: "2026-11-24T03:42:00.000Z",
    },
  ]
  server.use(
    http.get(`${API}/stores/7/conversations`, () =>
      HttpResponse.json({
        items: [
          {
            conversationId: "3:7",
            buyer: { name: "Minh Anh" },
            lastMessage: {
              content: "Còn hàng không shop?",
              sender: "NguoiMua",
              sentAt: "2026-11-24T03:42:00.000Z",
            },
            unreadCount: readCalls ? 0 : 1,
          },
        ],
        nextCursor: null,
        unreadConversationCount: readCalls ? 0 : 1,
        responseRate: 75,
      })
    ),
    http.get(/\/stores\/7\/conversations\/3:7\/messages$/, () =>
      HttpResponse.json({ items: [...messages].reverse(), nextCursor: null })
    ),
    http.post(/\/stores\/7\/conversations\/3:7\/read$/, () => {
      readCalls += 1
      messages[0] = { ...messages[0]!, read: true }
      return HttpResponse.json({ updatedCount: 1 })
    }),
    http.post(
      /\/stores\/7\/conversations\/3:7\/messages$/,
      async ({ request }) => {
        sent = await request.json()
        const message = {
          messageId: "3",
          sender: "CuaHang",
          content: "Dạ còn ạ",
          automatic: false,
          read: false,
          sentAt: "2026-11-24T04:00:00.000Z",
        }
        messages.push(message)
        return HttpResponse.json(message, { status: 201 })
      }
    ),
    http.get(`${API}/stores/7/auto-reply`, () =>
      HttpResponse.json({
        storeId: "7",
        enabled: false,
        message: null,
        updatedAt: null,
      })
    ),
    http.put(`${API}/stores/7/auto-reply`, async ({ request }) => {
      autoReply = await request.json()
      return HttpResponse.json({
        storeId: "7",
        enabled: true,
        message: "Shop sẽ trả lời sớm",
        updatedAt: "2026-11-24T05:00:00.000Z",
      })
    })
  )
  render(<SellerMessages storeId="7" initialConversationId="3:7" />)

  expect(await screen.findByText("Tỷ lệ phản hồi: 75%")).toBeInTheDocument()
  await waitFor(() => expect(readCalls).toBe(1))

  fireEvent.change(screen.getByLabelText("Nhập tin nhắn…"), {
    target: { value: "Dạ còn ạ" },
  })
  fireEvent.click(screen.getByRole("button", { name: "Gửi tin nhắn" }))
  expect(await screen.findByText("Dạ còn ạ")).toBeInTheDocument()
  expect(sent).toEqual({ content: "Dạ còn ạ" })

  const autoCard = (
    await screen.findByText("Trả lời tự động", {
      selector: "h2",
    })
  ).closest("section") as HTMLElement
  fireEvent.click(within(autoCard).getByLabelText("Bật trả lời tự động"))
  fireEvent.click(within(autoCard).getByRole("button", { name: "Lưu cài đặt" }))
  expect(
    within(autoCard).getByText("Nhập nội dung khi bật trả lời tự động.")
  ).toBeInTheDocument()
  expect(autoReply).toBeUndefined()

  fireEvent.change(within(autoCard).getByLabelText("Nội dung trả lời"), {
    target: { value: "Shop sẽ trả lời sớm" },
  })
  fireEvent.click(within(autoCard).getByRole("button", { name: "Lưu cài đặt" }))
  await waitFor(() =>
    expect(autoReply).toEqual({
      enabled: true,
      message: "Shop sẽ trả lời sớm",
    })
  )
  expect(await within(autoCard).findByText("Đang bật")).toBeInTheDocument()
})

it("thông báo: lọc theo cửa hàng và đánh dấu tất cả đã đọc", async () => {
  let read = false
  const requests: URLSearchParams[] = []
  server.use(
    http.get(`${API}/notifications`, ({ request }) => {
      requests.push(new URL(request.url).searchParams)
      return HttpResponse.json({
        items: [
          {
            id: "11",
            type: "TranhChap",
            title: "Tranh chấp mới",
            content: "Người mua đã mở tranh chấp",
            read,
            sentAt: "2026-11-24T03:42:00.000Z",
            storeId: "7",
          },
        ],
        nextCursor: null,
        unreadCount: read ? 0 : 1,
      })
    }),
    http.post(`${API}/notifications/read-all`, () => {
      read = true
      return HttpResponse.json({ updatedCount: 1 })
    })
  )
  render(<SellerNotifications storeId="7" />)

  expect(await screen.findByText("Tranh chấp mới")).toBeInTheDocument()
  expect(screen.getByText("1 chưa đọc")).toBeInTheDocument()
  expect(requests.at(-1)?.get("storeId")).toBeNull()

  fireEvent.click(screen.getByRole("button", { name: "Cửa hàng đang chọn" }))
  await waitFor(() => expect(requests.at(-1)?.get("storeId")).toBe("7"))

  fireEvent.click(
    screen.getByRole("button", { name: "Đánh dấu tất cả đã đọc" })
  )
  await waitFor(() => expect(screen.queryByText("1 chưa đọc")).toBeNull())
  expect(
    screen.getByRole("button", { name: "Đánh dấu tất cả đã đọc" })
  ).toBeDisabled()
})

it("khiếu nại hoàn hàng: bằng chứng hai bên, giới hạn ảnh và lỗi vượt giới hạn", async () => {
  const { signatureBodies } = mockUploads()
  let posted: unknown
  server.use(
    http.get(/\/stores\/7\/cases\/dispute:41:7$/, () =>
      HttpResponse.json({
        caseId: "dispute:41:7",
        status: "ChoXuLy",
        subject: {
          orderId: "41",
          orderCode: "DHS01",
          storeId: "7",
          storeName: "Gỗ Việt",
          productId: "30",
          productName: "Ghế bành Ôm",
        },
        buyerName: "Minh Anh",
        createdAt: "2026-11-24T03:42:00.000Z",
        closedAt: null,
        returnReason: "Ghế bị trầy",
        canAddEvidence: true,
        evidence: [
          {
            submittedBy: "NguoiMua",
            note: "Ảnh vết trầy",
            urls: ["https://a.vn/1.jpg", "https://a.vn/2.jpg"],
            submittedAt: "2026-11-24T03:42:00.000Z",
          },
          {
            submittedBy: "CuaHang",
            note: "Hàng nguyên vẹn khi giao",
            urls: ["https://b.vn/1.jpg", "https://b.vn/2.jpg"],
            submittedAt: "2026-11-25T03:42:00.000Z",
          },
        ],
        outcome: null,
        resolutionReason: null,
        history: [
          { action: "Tao", note: null, createdAt: "2026-11-25T03:42:00.000Z" },
        ],
      })
    ),
    http.post(
      /\/stores\/7\/cases\/dispute:41:7\/evidence$/,
      async ({ request }) => {
        posted = await request.json()
        return HttpResponse.json(
          {
            error: {
              code: "EVIDENCE_LIMIT_EXCEEDED",
              message: "Vượt giới hạn",
            },
          },
          { status: 409 }
        )
      }
    )
  )
  render(<SellerDisputeDetail storeId="7" caseId="dispute:41:7" />)

  expect(await screen.findByText("Ghế bị trầy")).toBeInTheDocument()
  expect(screen.getByText("Ảnh vết trầy")).toBeInTheDocument()
  expect(screen.getByText("Hàng nguyên vẹn khi giao")).toBeInTheDocument()
  expect(screen.getByText("Mở tranh chấp")).toBeInTheDocument()
  expect(
    screen.getByText("Sàn đang xem xét bằng chứng của hai bên.")
  ).toBeInTheDocument()

  // Hồ sơ còn 2 chỗ: chọn 3 tệp thì chỉ 2 tệp đầu được tải lên.
  fireEvent.change(
    screen.getByLabelText("Ảnh bằng chứng", {
      selector: 'input[type="file"]',
    }),
    {
      target: {
        files: ["a", "b", "c"].map(
          (name) =>
            new File([new Uint8Array(64)], `${name}.png`, { type: "image/png" })
        ),
      },
    }
  )
  expect(await screen.findByText("Đã đạt tối đa 2 tệp.")).toBeInTheDocument()
  expect(screen.getByText("Đã chọn 2/2 ảnh còn được gửi.")).toBeInTheDocument()
  // Phản hồi không có mã tranh chấp nên không gửi ngữ cảnh hồ sơ.
  expect(signatureBodies).toEqual([
    { purpose: "evidence" },
    { purpose: "evidence" },
  ])

  fireEvent.click(screen.getByRole("button", { name: "Xóa tệp 2" }))
  fireEvent.click(screen.getByRole("button", { name: "Gửi bằng chứng" }))
  expect(
    await screen.findByText("Hồ sơ đã đủ 6 bằng chứng.")
  ).toBeInTheDocument()
  expect(posted).toEqual({ evidenceUrls: [uploadedUrl(1)] })
})
