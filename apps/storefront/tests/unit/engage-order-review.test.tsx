import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { expect, it, vi } from "vitest"

import { OrderReviewAction } from "@/components/engage/order-review-action"

import base from "../../messages/vi.json"
import engage from "../../messages/vi/engage.json"
import { server } from "../mocks/server"
import { chooseImage, mockImageUploads, uploadedUrl } from "../mocks/uploads"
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
      messages={{ ...base, ...engage }}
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
      <OrderReviewAction orderId="500" orderCode="DS0500" storeId="10" />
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

it("tải ảnh đánh giá vào thư mục theo mã đơn và gửi imageUrls", async () => {
  const { signatureBodies } = mockImageUploads("danh-gia")
  let body: unknown
  server.use(
    http.get(STATUS, () => HttpResponse.json(status(false))),
    http.post(STATUS, async ({ request }) => {
      body = await request.json()
      return HttpResponse.json(
        { ...ownReview, reviewId: "product:500:10:1002", content: "Đẹp" },
        { status: 201 }
      )
    })
  )
  renderWithProviders(
    <WithMessages>
      <OrderReviewAction orderId="500" orderCode="DS0500" storeId="10" />
    </WithMessages>
  )

  fireEvent.click(await screen.findByRole("button", { name: "Đánh giá" }))
  const black = (await screen.findByText("Phân loại: Màu đen")).closest(
    "section"
  )!
  fireEvent.click(within(black).getAllByRole("radio")[4]!)
  fireEvent.change(within(black).getByLabelText("Nội dung đánh giá"), {
    target: { value: "Đẹp" },
  })
  chooseImage("Ảnh đánh giá (không bắt buộc)", black)
  expect(
    await within(black).findByRole("img", { name: "Xem trước ảnh 1" })
  ).toHaveAttribute("src", uploadedUrl("danh-gia", 1))
  fireEvent.click(within(black).getByRole("button", { name: "Gửi đánh giá" }))

  await waitFor(() =>
    expect(body).toEqual({
      variantId: "1002",
      rating: 5,
      content: "Đẹp",
      imageUrls: [uploadedUrl("danh-gia", 1)],
    })
  )
  expect(signatureBodies).toEqual([
    { purpose: "review-image", orderCode: "DS0500" },
  ])
})

// Hồi quy QA: nghiệp vụ không có đánh giá cửa hàng nên hộp thoại chỉ có các
// dòng sản phẩm.
it("không hiển thị phần đánh giá cửa hàng trong hộp thoại", async () => {
  server.use(http.get(STATUS, () => HttpResponse.json(status(false))))
  renderWithProviders(
    <WithMessages>
      <OrderReviewAction orderId="500" orderCode="DS0500" storeId="10" />
    </WithMessages>
  )

  fireEvent.click(await screen.findByRole("button", { name: "Đánh giá" }))
  await screen.findByText("Phân loại: Màu đen")
  expect(screen.queryByText(/Đánh giá cửa hàng/)).not.toBeInTheDocument()
  expect(screen.getAllByRole("button", { name: "Gửi đánh giá" })).toHaveLength(
    1
  )
  expect(screen.getAllByLabelText("Nội dung đánh giá")).toHaveLength(1)
})

it("coi là đã đánh giá xong khi mọi dòng sản phẩm đã có đánh giá", async () => {
  server.use(http.get(STATUS, () => HttpResponse.json(status(true))))
  renderWithProviders(
    <WithMessages>
      <OrderReviewAction orderId="500" orderCode="DS0500" storeId="10" />
    </WithMessages>
  )

  fireEvent.click(await screen.findByRole("button", { name: "Xem đánh giá" }))
  await screen.findByText("Phân loại: Màu đen")
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
  expect(screen.queryByText(/Đánh giá cửa hàng/)).not.toBeInTheDocument()
})
