import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import {
  AuthFrameSkeleton,
  PageHeaderSkeleton,
  SellerSkeletonPage,
  TableSkeleton,
} from "@/components/seller/seller-skeletons"

describe("seller skeletons", () => {
  it("đánh dấu vùng đang tải kèm nhãn ẩn cho trình đọc màn hình", () => {
    render(
      <SellerSkeletonPage label="Đang tải…">
        <PageHeaderSkeleton description actions={["outline", "primary"]} />
        <TableSkeleton columns={["product", "money", "badge", "actions"]} />
      </SellerSkeletonPage>
    )
    const label = screen.getByText("Đang tải…")
    expect(label).toHaveClass("sr-only")
    expect(label.parentElement).toHaveAttribute("aria-busy", "true")
  })

  it("bảng giả đúng số cột và ẩn khỏi cây trợ năng", () => {
    const { container } = render(
      <TableSkeleton columns={["text", "lines", "money"]} rows={4} />
    )
    const table = container.querySelector("table")
    expect(table).toHaveAttribute("aria-hidden", "true")
    expect(container.querySelectorAll("thead th")).toHaveLength(3)
    expect(container.querySelectorAll("tbody tr")).toHaveLength(4)
  })

  it("khung xác thực có vùng aria-busy và số trường theo trang", () => {
    const { container } = render(
      <AuthFrameSkeleton label="Loading…" fields={4} />
    )
    expect(screen.getByText("Loading…").parentElement).toHaveAttribute(
      "aria-busy",
      "true"
    )
    // Mỗi trường gồm nhãn + ô nhập h-11 bo lg.
    expect(container.querySelectorAll(".h-11.rounded-lg")).toHaveLength(4)
  })
})
