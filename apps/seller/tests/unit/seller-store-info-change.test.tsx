import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { SellerStoreInfo } from "@/components/seller/seller-store-info"

import seller from "../../messages/vi/seller.json"
import { server } from "../mocks/server"
import { fireEvent, renderWithProviders, screen, waitFor } from "../test-utils"

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock("@/components/seller/selected-store", () => ({
  useSelectedStoreId: () => "5",
  useSelectStore: () => vi.fn(),
}))
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: unknown; children: ReactNode }) => (
    <a href={typeof href === "string" ? href : "#"}>{children}</a>
  ),
  usePathname: () => "/store",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))

// Radix Select cần vài API con trỏ/cuộn mà jsdom chưa có.
beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.releasePointerCapture ??= () => undefined
  Element.prototype.scrollIntoView ??= () => undefined
})

const API = "http://localhost:3000/api/v1"
const STORE = `${API}/seller/stores/5`

type StoreDetails = Record<string, unknown>

function details(overrides: StoreDetails = {}): StoreDetails {
  return {
    storeId: "5",
    name: "Nội thất Mộc",
    code: "CH0005",
    province: "Hà Nội",
    status: "HoatDong",
    verificationStatus: "DaXacMinh",
    imageUrl: null,
    description: null,
    ward: "Phường Ba Đình",
    address: "12 Kim Mã",
    phone: "0901234567",
    rejectionReason: null,
    infoChange: null,
    ...overrides,
  }
}

const pendingChange = {
  changeId: "9",
  status: "ChoDuyet",
  requested: {
    name: "Gỗ Mới",
    phone: null,
    province: "Hà Nội",
    ward: "Phường Ba Đình",
    address: "5 Láng Hạ",
  },
  rejectionReason: null,
  submittedAt: "2026-12-01T03:00:00.000Z",
  reviewedAt: null,
}

/** GET trả bản ghi hiện tại; mutation cập nhật bản ghi để lần tải lại khớp. */
function useStore(initial: StoreDetails) {
  const state = { current: initial }
  server.use(
    http.get(STORE, () => HttpResponse.json(state.current)),
    http.get(`${API}/seller/stores`, () =>
      HttpResponse.json({ items: [], total: 0 })
    ),
    http.get(`${API}/locations/provinces`, () =>
      HttpResponse.json({
        items: [
          { code: "01", name: "Hà Nội" },
          { code: "79", name: "Hồ Chí Minh" },
        ],
      })
    ),
    http.get(`${API}/locations/provinces/01/wards`, () =>
      HttpResponse.json({ items: [{ code: "00004", name: "Phường Ba Đình" }] })
    )
  )
  return state
}

function render() {
  return renderWithProviders(
    <NextIntlClientProvider
      locale="vi"
      messages={seller}
      timeZone="Asia/Ho_Chi_Minh"
    >
      <SellerStoreInfo />
    </NextIntlClientProvider>
  )
}

function type(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

/** Đợi tra mã tỉnh/phường từ tên đang lưu. */
async function waitForLocation() {
  await waitFor(() =>
    expect(
      screen.getByRole("combobox", { name: /Phường \/ Xã/ })
    ).toHaveTextContent("Phường Ba Đình")
  )
}

describe("yêu cầu đổi thông tin cửa hàng", () => {
  it("cửa hàng đã xác minh gửi yêu cầu và hiện banner chờ duyệt", async () => {
    const state = useStore(details())
    const bodies: unknown[] = []
    server.use(
      http.post(`${STORE}/info-change`, async ({ request }) => {
        bodies.push(await request.json())
        state.current = details({ infoChange: pendingChange })
        return HttpResponse.json(state.current)
      })
    )
    render()

    await screen.findByDisplayValue("Nội thất Mộc")
    expect(
      screen.getByText(/Thay đổi chỉ có hiệu lực sau khi sàn duyệt/)
    ).toBeInTheDocument()
    await waitForLocation()

    type(/Tên cửa hàng/, " Gỗ Mới ")
    type(/Địa chỉ chi tiết/, "5 Láng Hạ")
    fireEvent.click(
      screen.getByRole("button", { name: "Gửi yêu cầu thay đổi" })
    )
    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toEqual({
      name: "Gỗ Mới",
      address: { provinceCode: "01", wardCode: "00004", detail: "5 Láng Hạ" },
    })

    expect(
      await screen.findByText("Đang chờ sàn duyệt thay đổi")
    ).toBeInTheDocument()
    expect(screen.getByText("Tên cửa hàng: Gỗ Mới")).toBeInTheDocument()
    expect(
      screen.getByText("Địa chỉ lấy hàng: 5 Láng Hạ, Phường Ba Đình, Hà Nội")
    ).toBeInTheDocument()
    expect(
      screen.queryByText(/Số điện thoại cửa hàng:/)
    ).not.toBeInTheDocument()
    expect(screen.getByText(/Gửi lúc/)).toBeInTheDocument()
    // Cửa hàng giữ thông tin cũ trong lúc chờ duyệt.
    expect(screen.getByLabelText(/Tên cửa hàng/)).toHaveValue("Nội thất Mộc")
  })

  it("không gọi API khi chưa thay đổi gì", async () => {
    useStore(details())
    const bodies: unknown[] = []
    server.use(
      http.post(`${STORE}/info-change`, async ({ request }) => {
        bodies.push(await request.json())
        return HttpResponse.json(details())
      })
    )
    render()
    await screen.findByDisplayValue("Nội thất Mộc")
    await waitForLocation()
    fireEvent.click(
      screen.getByRole("button", { name: "Gửi yêu cầu thay đổi" })
    )
    expect(
      await screen.findByText("Thông tin chưa có thay đổi nào.")
    ).toBeInTheDocument()
    expect(bodies).toHaveLength(0)
  })

  it("hủy yêu cầu đang chờ bằng DELETE", async () => {
    const state = useStore(details({ infoChange: pendingChange }))
    let deletes = 0
    server.use(
      http.delete(`${STORE}/info-change`, () => {
        deletes += 1
        state.current = details()
        return HttpResponse.json(state.current)
      })
    )
    render()

    fireEvent.click(await screen.findByRole("button", { name: "Hủy yêu cầu" }))
    await waitFor(() => expect(deletes).toBe(1))
    await waitFor(() =>
      expect(
        screen.queryByText("Đang chờ sàn duyệt thay đổi")
      ).not.toBeInTheDocument()
    )
  })

  it("hiện lý do khi yêu cầu bị từ chối", async () => {
    useStore(
      details({
        infoChange: {
          ...pendingChange,
          status: "TuChoi",
          rejectionReason: "Địa chỉ không khớp giấy tờ",
          reviewedAt: "2026-12-02T03:00:00.000Z",
        },
      })
    )
    render()
    expect(
      await screen.findByText("Yêu cầu thay đổi bị từ chối")
    ).toBeInTheDocument()
    expect(
      screen.getByText("Lý do: Địa chỉ không khớp giấy tờ")
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Hủy yêu cầu" })
    ).not.toBeInTheDocument()
  })

  it("cửa hàng chưa xác minh lưu và áp dụng ngay", async () => {
    const state = useStore(details({ verificationStatus: "ChuaNop" }))
    const bodies: unknown[] = []
    server.use(
      http.post(`${STORE}/info-change`, async ({ request }) => {
        bodies.push(await request.json())
        state.current = details({
          verificationStatus: "ChuaNop",
          phone: "0912345678",
        })
        return HttpResponse.json(state.current)
      })
    )
    render()

    await screen.findByDisplayValue("Nội thất Mộc")
    expect(
      screen.getByText(
        "Cửa hàng chưa được xác minh nên thay đổi được áp dụng ngay."
      )
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Gửi yêu cầu thay đổi" })
    ).not.toBeInTheDocument()
    await waitForLocation()

    type(/Số điện thoại cửa hàng/, "0912345678")
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))
    await waitFor(() => expect(bodies).toEqual([{ phone: "0912345678" }]))
    expect(await screen.findByDisplayValue("0912345678")).toBeInTheDocument()
    expect(
      screen.queryByText("Đang chờ sàn duyệt thay đổi")
    ).not.toBeInTheDocument()
  })

  it("gắn lỗi địa giới không hợp lệ vào ô phường", async () => {
    useStore(details({ verificationStatus: "TuChoi" }))
    server.use(
      http.post(`${STORE}/info-change`, () =>
        HttpResponse.json(
          { error: { code: "INVALID_ADDRESS_LOCATION", message: "x" } },
          { status: 400 }
        )
      )
    )
    render()
    await screen.findByDisplayValue("Nội thất Mộc")
    await waitForLocation()
    type(/Địa chỉ chi tiết/, "5 Láng Hạ")
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))
    await waitFor(() =>
      expect(
        screen.getByRole("combobox", { name: /Phường \/ Xã/ })
      ).toHaveAttribute("aria-invalid", "true")
    )
    expect(
      screen.getAllByText("Phường / xã không thuộc tỉnh / thành phố đã chọn.")
        .length
    ).toBeGreaterThan(0)
  })

  it("hồ sơ đang chờ duyệt thì khóa chỉnh sửa", async () => {
    useStore(details({ verificationStatus: "ChoDuyet" }))
    render()
    expect(
      await screen.findByText(
        "Không thể chỉnh sửa khi hồ sơ cửa hàng đang được sàn xét duyệt."
      )
    ).toBeInTheDocument()
    expect(screen.getByLabelText(/Tên cửa hàng/)).toBeDisabled()
    expect(screen.getByLabelText(/Số điện thoại cửa hàng/)).toBeDisabled()
    expect(
      screen.queryByRole("button", { name: "Gửi yêu cầu thay đổi" })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Lưu" })
    ).not.toBeInTheDocument()
  })
})
