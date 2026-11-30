import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { TableBones } from "@/components/admin-shell/admin-skeletons"

// Nhãn đã dịch lấy qua next-intl/server; thay bằng chuỗi cố định để render
// `loading.tsx` (Server Component bất đồng bộ) trong jsdom.
vi.mock("@/components/admin-shell/admin-loading-label", () => ({
  getAdminLoadingLabel: async () => "Đang tải dữ liệu…",
}))

import StoresLoading from "@/app/[locale]/(app)/stores/(list)/loading"
import DashboardLoading from "@/app/[locale]/(app)/dashboard/loading"

afterEach(cleanup)

it("đánh dấu vùng đang tải kèm nhãn ẩn cho trình đọc màn hình", async () => {
  const { container } = render(await DashboardLoading())
  const region = container.querySelector("[aria-busy='true']")
  expect(region).not.toBeNull()
  expect(screen.getByText("Đang tải dữ liệu…")).toHaveClass("sr-only")
  // Giữ đúng lưới hẹp của trang tổng quan.
  expect(region).toHaveClass("max-w-[976px]")
})

it("khung chờ danh sách gian hàng có bảng 6 cột như bảng thật", async () => {
  const { container } = render(await StoresLoading())
  expect(container.querySelector("[aria-busy='true']")).not.toBeNull()
  expect(container.querySelectorAll("thead th")).toHaveLength(6)
})

it("TableBones dựng đủ số hàng và ẩn bảng khỏi cây trợ năng", () => {
  const { container } = render(
    <TableBones rows={3} columns={[{ width: "w-10" }, { width: "w-20" }]} />
  )
  const table = container.querySelector("table")
  expect(table).toHaveAttribute("aria-hidden", "true")
  expect(container.querySelectorAll("tbody tr")).toHaveLength(3)
  expect(container.querySelectorAll("tbody td")).toHaveLength(6)
})
