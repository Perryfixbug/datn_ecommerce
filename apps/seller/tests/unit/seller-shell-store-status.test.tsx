import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import { describe, expect, it, vi } from "vitest"

import type { SellerStoreDetails } from "@/components/seller/seller-forms"
import { storeStatusAction } from "@/components/seller/seller-helpers"
import { SellerStoreStatusControl } from "@/components/seller/seller-store-status-control"

import seller from "../../messages/vi/seller.json"
import { server } from "../mocks/server"
import { fireEvent, renderWithProviders, screen, waitFor } from "../test-utils"

// seller-query-state dùng điều hướng next-intl; thay bằng bản giả để không cần router Next.
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children }: { children: unknown }) => children,
  useRouter: () => ({ push: vi.fn() }),
}))

const API = "http://localhost:3000/api/v1/seller/stores/7"

const store: SellerStoreDetails = {
  storeId: "7",
  name: "Nội thất Gỗ Việt",
  code: "SH0001284",
  province: "Hà Nội",
  status: "HoatDong",
  verificationStatus: "DaXacMinh",
  imageUrl: null,
  description: null,
  ward: "Phường Láng",
  address: "Số 1",
  phone: "0900000000",
  rejectionReason: null,
  infoChange: null,
}

function renderControl(value: SellerStoreDetails) {
  return renderWithProviders(
    <NextIntlClientProvider
      locale="vi"
      messages={seller}
      timeZone="Asia/Ho_Chi_Minh"
    >
      <SellerStoreStatusControl storeId="7" store={value} />
    </NextIntlClientProvider>
  )
}

describe("storeStatusAction", () => {
  it("chọn thao tác theo trạng thái và xét duyệt", () => {
    expect(storeStatusAction("HoatDong", "DaXacMinh")).toBe("pause")
    expect(storeStatusAction("TamDong", "DaXacMinh")).toBe("resume")
    expect(storeStatusAction("BiKhoa", "DaXacMinh")).toBe("locked")
    expect(storeStatusAction("BiKhoa", "ChoDuyet")).toBe("locked")
    expect(storeStatusAction("HoatDong", "ChoDuyet")).toBe("unverified")
  })
})

describe("SellerStoreStatusControl", () => {
  it("xác nhận trước khi tạm đóng và cảnh báo hủy đơn", async () => {
    let calls = 0
    server.use(
      http.post(`${API}/pause`, () => {
        calls += 1
        return HttpResponse.json({ ...store, status: "TamDong" })
      })
    )
    renderControl(store)
    fireEvent.click(screen.getByRole("button", { name: "Tạm đóng gian hàng" }))
    const dialog = await screen.findByRole("alertdialog")
    expect(dialog).toHaveTextContent("Chờ xác nhận và Đang chuẩn bị")
    expect(dialog).toHaveTextContent("Đơn Đang giao vẫn tiếp tục")
    expect(calls).toBe(0)
    fireEvent.click(screen.getByRole("button", { name: "Tạm đóng" }))
    await waitFor(() => expect(calls).toBe(1))
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
    )
  })

  it("mở lại gian hàng đang tạm đóng", async () => {
    let calls = 0
    server.use(
      http.post(`${API}/resume`, () => {
        calls += 1
        return HttpResponse.json({ ...store, status: "HoatDong" })
      })
    )
    renderControl({ ...store, status: "TamDong" })
    fireEvent.click(screen.getByRole("button", { name: "Mở lại gian hàng" }))
    await waitFor(() => expect(calls).toBe(1))
  })

  it("gian hàng bị khóa không có thao tác và hiển thị giải thích", () => {
    renderControl({ ...store, status: "BiKhoa" })
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
    expect(screen.getByRole("status")).toHaveTextContent(
      "Chỉ quản trị viên gỡ khóa được"
    )
  })
})
