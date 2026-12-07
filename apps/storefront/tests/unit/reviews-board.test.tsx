import { NextIntlClientProvider } from "next-intl"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { ReviewsBoard } from "@/components/engage/reviews-board"

import base from "../../messages/vi.json"
import engage from "../../messages/vi/engage.json"
import { fireEvent, render, screen } from "../test-utils"

const page = {
  items: [],
  nextCursor: null,
  total: 0,
  summary: {
    average: 4.2,
    total: 10,
    breakdown: { one: 0, two: 1, three: 1, four: 3, five: 5 },
  },
}
const query = {
  data: page,
  isPending: false,
  isFetching: false,
  error: null,
  refetch: vi.fn(),
}
vi.mock("@shared/api-client/shop", () => ({
  useShopProductReviewsListProductReviews: () => query,
  useShopStoreReviewsListStoreReviews: () => query,
}))

// Radix Select cần vài API con trỏ/cuộn mà jsdom chưa có.
beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.releasePointerCapture ??= () => undefined
  Element.prototype.scrollIntoView ??= () => undefined
})

describe("lọc đánh giá theo sao", () => {
  it("hiện số đánh giá cạnh từng mức sao", () => {
    render(
      <NextIntlClientProvider
        locale="vi"
        messages={{ ...base, ...engage }}
        timeZone="Asia/Ho_Chi_Minh"
      >
        <ReviewsBoard
          title="Đánh giá"
          target={{ kind: "product", productId: "1" }}
        />
      </NextIntlClientProvider>
    )
    const select = screen.getByRole("combobox")
    expect(select).toHaveTextContent("Tất cả số sao (10)")
    fireEvent.keyDown(select, { key: "Enter" })
    for (const label of ["5 sao (5)", "4 sao (3)", "2 sao (1)", "1 sao (0)"])
      expect(screen.getByRole("option", { name: label })).toBeInTheDocument()
  })
})
