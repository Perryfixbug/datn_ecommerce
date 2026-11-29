import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { expect, it, vi } from "vitest"

import { OrderReviewAction } from "@/components/engage/order-review-action"

import engage from "../../messages/vi/engage.json"
import { server } from "../mocks/server"
import {
  fireEvent,
  renderWithProviders,
  screen,
  waitFor,
  within,
} from "../test-utils"

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}))

const API = "http://localhost:3000/api/v1"
const STATUS = `${API}/orders/500/stores/10/reviews`

function WithMessages({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider
      locale="vi"
      messages={engage}
      timeZone="Asia/Ho_Chi_Minh"
    >
      {children}
    </NextIntlClientProvider>
  )
}

const ownReview = {
  reviewId: "product:500:10:1001",
  rating: 5,
  content: "Ghế chắc chắn",
  imageUrls: [],
  createdAt: "2026-11-25T10:00:00.000Z",
  reply: null,
}

// Hai dòng biến thể của cùng sản phẩm (R-25): mỗi dòng đánh giá riêng.
function status(secondReviewed: boolean) {
  return {
    orderId: "500",
    storeId: "10",
    storeName: "Gỗ Việt",
    canReview: true,
    reviewDeadline: "2026-12-20T10:00:00.000Z",
    lines: [
      {
        productId: "100",
        variantId: "1001",
        productName: "Ghế gỗ",
        variantName: "Màu nâu",
        imageUrl: null,
        review: ownReview,
      },
      {
        productId: "100",
        variantId: "1002",
        productName: "Ghế gỗ",
        variantName: "Màu đen",
        imageUrl: null,
        review: secondReviewed
          ? { ...ownReview, reviewId: "product:500:10:1002", content: "Đẹp" }
          : null,
      },
    ],
    storeReview: null,
  }
}

it("hiện một form đánh giá cho mỗi dòng biến thể và gửi variantId", async () => {
  let body: unknown
  let reviewed = false
  server.use(
    http.get(STATUS, () => HttpResponse.json(status(reviewed))),
    http.post(STATUS, async ({ request }) => {
      body = await request.json()
      reviewed = true
      return HttpResponse.json(
        { ...ownReview, reviewId: "product:500:10:1002", content: "Đẹp" },
        { status: 201 }
      )
    })
  )
  renderWithProviders(
    <WithMessages>
      <OrderReviewAction orderId="500" storeId="10" />
    </WithMessages>
  )

  fireEvent.click(await screen.findByRole("button", { name: "Đánh giá" }))
  const brown = (await screen.findByText("Phân loại: Màu nâu")).closest(
    "section"
  )!
  const black = screen.getByText("Phân loại: Màu đen").closest("section")!
  expect(within(brown).getByText("Ghế gỗ")).toBeInTheDocument()
  expect(within(brown).getByText("Ghế chắc chắn")).toBeInTheDocument()
  expect(within(brown).queryByRole("textbox")).not.toBeInTheDocument()

  fireEvent.click(within(black).getAllByRole("radio")[3]!)
  fireEvent.change(within(black).getByLabelText("Nội dung đánh giá"), {
    target: { value: "  Đẹp  " },
  })
  fireEvent.click(within(black).getByRole("button", { name: "Gửi đánh giá" }))

  await waitFor(() =>
    expect(body).toEqual({ variantId: "1002", rating: 4, content: "Đẹp" })
  )
  expect(await screen.findByText("Đẹp")).toBeInTheDocument()
})
