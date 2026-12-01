import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import type { SellerOwnerProfile } from "@/components/seller/seller-forms"
import { SellerOwnerProfile as OwnerProfilePage } from "@/components/seller/seller-owner-profile"
import { SellerStores } from "@/components/seller/seller-stores"
import { StoreRegistrationForm } from "@/components/seller/store-registration-form"

import seller from "../../messages/vi/seller.json"
import { server } from "../mocks/server"
import {
  fireEvent,
  renderWithProviders,
  screen,
  waitFor,
  within,
} from "../test-utils"
import { chooseFile, mockUploads, uploadedUrl } from "../upload-mocks"

const { push } = vi.hoisted(() => ({ push: vi.fn() }))

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(""),
}))
vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    className,
  }: {
    href: string | { pathname: string; query?: Record<string, string> }
    children: ReactNode
    className?: string
  }) => (
    <a
      className={className}
      href={
        typeof href === "string"
          ? href
          : `${href.pathname}${href.query ? `?${new URLSearchParams(href.query)}` : ""}`
      }
    >
      {children}
    </a>
  ),
  usePathname: () => "/stores/new",
  useRouter: () => ({ push, replace: vi.fn() }),
}))

// Radix Select cần vài API con trỏ/cuộn mà jsdom chưa có.
beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.releasePointerCapture ??= () => undefined
  Element.prototype.scrollIntoView ??= () => undefined
})

afterEach(() => push.mockReset())

const API = "http://localhost:3000/api/v1"

const emptyProfile: SellerOwnerProfile = {
  completed: false,
  locked: false,
  taxType: null,
  companyName: null,
  taxCode: null,
  idNumberMasked: null,
  idFrontUrl: null,
  idBackUrl: null,
}

const savedProfile: SellerOwnerProfile = {
  completed: true,
  locked: false,
  taxType: "HoKinhDoanh",
  companyName: "Hộ kinh doanh Gỗ Việt",
  taxCode: "0101234567",
  idNumberMasked: "********7890",
  idFrontUrl: "https://cdn.anha.vn/cccd/front.jpg",
  idBackUrl: "https://cdn.anha.vn/cccd/back.jpg",
}

function summary(storeId: string, verificationStatus = "DaXacMinh") {
  return {
    storeId,
    name: `Cửa hàng ${storeId}`,
    code: `CH${storeId}`,
    province: "Hà Nội",
    status: "HoatDong",
    verificationStatus,
  }
}

function useApi({
  profile = emptyProfile,
  stores = [] as ReturnType<typeof summary>[],
}: {
  profile?: SellerOwnerProfile
  stores?: ReturnType<typeof summary>[]
}) {
  server.use(
    http.get(`${API}/seller/owner-profile`, () => HttpResponse.json(profile)),
    http.get(`${API}/seller/stores`, () =>
      HttpResponse.json({ items: stores, total: stores.length })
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
}

function render(ui: ReactNode) {
  return renderWithProviders(
    <NextIntlClientProvider
      locale="vi"
      messages={seller}
      timeZone="Asia/Ho_Chi_Minh"
    >
      {ui}
    </NextIntlClientProvider>
  )
}

function type(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

async function pick(label: RegExp, option: string) {
  const trigger = await screen.findByRole("combobox", { name: label })
  await waitFor(() => expect(trigger).toBeEnabled())
  fireEvent.keyDown(trigger, { key: "Enter" })
  fireEvent.click(await screen.findByRole("option", { name: option }))
}

async function fillStore() {
  type(/Tên cửa hàng/, "  Nội thất Mộc  ")
  type(/Số điện thoại cửa hàng/, "0901234567")
  await pick(/Tỉnh \/ Thành phố/, "Hà Nội")
  await pick(/Phường \/ Xã/, "Phường Ba Đình")
  type(/Địa chỉ chi tiết/, "12 Kim Mã")
}

function captureCreate(status = 201, body: unknown = { storeId: "42" }) {
  const calls: unknown[] = []
  server.use(
    http.post(`${API}/seller/stores`, async ({ request }) => {
      calls.push(await request.json())
      return HttpResponse.json(body as Record<string, unknown>, { status })
    })
  )
  return calls
}

const submit = () =>
  fireEvent.click(screen.getByRole("button", { name: "Gửi hồ sơ" }))

describe("StoreRegistrationForm", () => {
  it("chưa lưu hồ sơ chủ: bắt buộc theo loại thuế rồi gửi kèm owner", async () => {
    useApi({})
    const { signatureBodies } = mockUploads()
    const calls = captureCreate()
    render(<StoreRegistrationForm />)

    await screen.findByText("Loại hình nộp thuế")
    // Cá nhân: không có tên doanh nghiệp, mã số thuế không bắt buộc.
    expect(screen.queryByLabelText(/Tên doanh nghiệp/)).not.toBeInTheDocument()
    submit()
    await waitFor(() =>
      expect(screen.getByLabelText(/Số CCCD/)).toHaveAttribute(
        "aria-invalid",
        "true"
      )
    )
    expect(screen.getByLabelText(/Tên cửa hàng/)).toHaveAttribute(
      "aria-invalid",
      "true"
    )
    expect(screen.getByLabelText(/Mã số thuế/)).toHaveAttribute(
      "aria-invalid",
      "false"
    )

    // Doanh nghiệp: cần tên doanh nghiệp và mã số thuế.
    fireEvent.click(screen.getByLabelText("Doanh nghiệp"))
    submit()
    await waitFor(() =>
      expect(screen.getByLabelText(/Tên doanh nghiệp/)).toHaveAttribute(
        "aria-invalid",
        "true"
      )
    )
    expect(screen.getByLabelText(/Mã số thuế/)).toHaveAttribute(
      "aria-invalid",
      "true"
    )

    fireEvent.click(screen.getByLabelText("Hộ kinh doanh"))
    await fillStore()
    type(/Mã số thuế/, "123")
    type(/Số CCCD/, "001099012345")
    chooseFile("Ảnh đại diện")
    await screen.findByRole("img", { name: "Xem trước tệp 1" })
    chooseFile("Ảnh CCCD mặt trước")
    await waitFor(() => expect(signatureBodies).toHaveLength(2))
    await waitFor(() =>
      expect(
        screen.getAllByRole("img", { name: "Xem trước tệp 1" })
      ).toHaveLength(2)
    )
    chooseFile("Ảnh CCCD mặt sau")
    await waitFor(() =>
      expect(
        screen.getAllByRole("img", { name: "Xem trước tệp 1" })
      ).toHaveLength(3)
    )
    // Cửa hàng chưa có mã: không gửi ngữ cảnh; CCCD đặt tên theo mặt.
    expect(signatureBodies).toEqual([
      { purpose: "store-image" },
      { purpose: "identity", name: "mat-truoc" },
      { purpose: "identity", name: "mat-sau" },
    ])
    submit()
    await waitFor(() =>
      expect(
        screen.getByText("Mã số thuế gồm 10 hoặc 13 chữ số.")
      ).toBeInTheDocument()
    )
    expect(calls).toHaveLength(0)

    type(/Mã số thuế/, "0101234567")
    submit()
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(calls[0]).toEqual({
      store: {
        name: "Nội thất Mộc",
        description: null,
        imageUrl: uploadedUrl(1),
        phone: "0901234567",
        address: { provinceCode: "01", wardCode: "00004", detail: "12 Kim Mã" },
      },
      owner: {
        taxType: "HoKinhDoanh",
        companyName: null,
        taxCode: "0101234567",
        idNumber: "001099012345",
        idFrontUrl: uploadedUrl(2),
        idBackUrl: uploadedUrl(3),
      },
    })
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith({
        pathname: "/store",
        query: { store: "42" },
      })
    )
  }, 15_000) // Nhiều bước (chọn địa chỉ, tải 3 ảnh) nên chậm khi chạy song song.

  it("đã lưu hồ sơ chủ: hiện tóm tắt và gửi không kèm owner", async () => {
    useApi({ profile: savedProfile, stores: [summary("1")] })
    const calls = captureCreate()
    render(<StoreRegistrationForm />)

    expect(await screen.findByText("Dùng hồ sơ chủ đã lưu")).toBeInTheDocument()
    expect(screen.getByText("********7890")).toBeInTheDocument()
    expect(screen.queryByLabelText(/Số CCCD/)).not.toBeInTheDocument()

    await fillStore()
    submit()
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(calls[0]).not.toHaveProperty("owner")
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith({
        pathname: "/store",
        query: { store: "42" },
      })
    )
  })

  it("mở cập nhật hồ sơ chủ đã lưu, điền sẵn và yêu cầu nhập lại CCCD", async () => {
    useApi({ profile: savedProfile })
    render(<StoreRegistrationForm />)

    fireEvent.click(
      await screen.findByRole("button", { name: "Cập nhật hồ sơ chủ" })
    )
    expect(screen.getByLabelText(/Mã số thuế/)).toHaveValue("0101234567")
    expect(screen.getByLabelText(/Số CCCD/)).toHaveValue("")
    expect(
      screen.getByText(
        "Đang lưu ********7890. Nhập lại đầy đủ 12 số để cập nhật."
      )
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Dùng hồ sơ đã lưu" }))
    expect(screen.queryByLabelText(/Số CCCD/)).not.toBeInTheDocument()
  })

  it("hồ sơ chủ đã khóa thì không cho cập nhật", async () => {
    useApi({ profile: { ...savedProfile, locked: true } })
    render(<StoreRegistrationForm />)

    expect(
      await screen.findByText(/Hồ sơ chủ đã khóa vì bạn có cửa hàng/)
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Cập nhật hồ sơ chủ" })
    ).not.toBeInTheDocument()
  })

  it("gắn lỗi field từ backend và báo vượt giới hạn cửa hàng", async () => {
    useApi({ profile: savedProfile })
    captureCreate(400, {
      error: {
        code: "VALIDATION_ERROR",
        message: "Dữ liệu không hợp lệ",
        details: [{ field: "body.store.phone", message: "SĐT đã bị chặn" }],
      },
    })
    render(<StoreRegistrationForm />)
    await screen.findByText("Dùng hồ sơ chủ đã lưu")
    await fillStore()
    submit()
    expect(await screen.findByText("SĐT đã bị chặn")).toBeInTheDocument()
    expect(screen.getByLabelText(/Số điện thoại cửa hàng/)).toHaveAttribute(
      "aria-invalid",
      "true"
    )

    captureCreate(409, {
      error: { code: "STORE_LIMIT_REACHED", message: "limit" },
    })
    submit()
    expect(
      await screen.findByText("Bạn đã có đủ 3 cửa hàng, không thể tạo thêm.")
    ).toBeInTheDocument()
    expect(push).not.toHaveBeenCalled()
  })
})

describe("SellerStores tạo cửa hàng", () => {
  it("mở liên kết tạo cửa hàng khi chưa đủ 3 cửa hàng", async () => {
    useApi({ stores: [summary("1")] })
    render(<SellerStores />)
    await screen.findByText("Cửa hàng 1")
    const links = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("href") === "/stores/new")
    expect(links).toHaveLength(2)
  })

  it("đủ 3 cửa hàng thì khóa nút tạo kèm lý do", async () => {
    useApi({ stores: [summary("1"), summary("2"), summary("3")] })
    render(<SellerStores />)
    await screen.findByText("Cửa hàng 3")
    const button = screen.getByRole("button", { name: "Tạo cửa hàng" })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute("title", "Mỗi người bán tối đa 3 cửa hàng.")
    expect(button).toHaveAccessibleDescription(
      "Mỗi người bán tối đa 3 cửa hàng."
    )
    expect(
      screen
        .queryAllByRole("link")
        .some((link) => link.getAttribute("href") === "/stores/new")
    ).toBe(false)
  })

  it("gửi lại hồ sơ thiếu hồ sơ chủ thì chỉ dẫn sang trang hồ sơ chủ", async () => {
    useApi({ stores: [summary("5", "TuChoi")] })
    server.use(
      http.get(`${API}/seller/stores/5`, () =>
        HttpResponse.json({
          ...summary("5", "TuChoi"),
          rejectionReason: "Ảnh mờ",
        })
      ),
      http.post(`${API}/seller/stores/5/submission`, () =>
        HttpResponse.json(
          { error: { code: "OWNER_PROFILE_REQUIRED", message: "x" } },
          { status: 400 }
        )
      )
    )
    render(<SellerStores />)
    fireEvent.click(
      await screen.findByRole("button", { name: "Gửi lại hồ sơ" })
    )
    const alert = await screen.findByText(/Cửa hàng cần hồ sơ chủ/)
    const link = within(alert.closest("[role=alert]") as HTMLElement).getByRole(
      "link",
      { name: "Cập nhật hồ sơ chủ" }
    )
    expect(link).toHaveAttribute("href", "/account/owner-profile")
  })
})

describe("SellerOwnerProfile", () => {
  it("cập nhật hồ sơ chủ bằng PUT và hiện số CCCD che mới", async () => {
    useApi({ profile: savedProfile })
    const bodies: unknown[] = []
    server.use(
      http.put(`${API}/seller/owner-profile`, async ({ request }) => {
        bodies.push(await request.json())
        return HttpResponse.json({
          ...savedProfile,
          taxType: "DoanhNghiep",
          companyName: "Công ty Gỗ Việt",
          idNumberMasked: "********4321",
        })
      })
    )
    render(<OwnerProfilePage />)

    await waitFor(() =>
      expect(screen.getByLabelText(/Mã số thuế/)).toHaveValue("0101234567")
    )
    fireEvent.click(screen.getByRole("button", { name: "Lưu hồ sơ chủ" }))
    await waitFor(() =>
      expect(screen.getByLabelText(/Số CCCD/)).toHaveAttribute(
        "aria-invalid",
        "true"
      )
    )
    expect(bodies).toHaveLength(0)

    fireEvent.click(screen.getByLabelText("Doanh nghiệp"))
    type(/Tên doanh nghiệp/, "Công ty Gỗ Việt")
    type(/Số CCCD/, "001099004321")
    fireEvent.click(screen.getByRole("button", { name: "Lưu hồ sơ chủ" }))
    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toEqual({
      taxType: "DoanhNghiep",
      companyName: "Công ty Gỗ Việt",
      taxCode: "0101234567",
      idNumber: "001099004321",
      idFrontUrl: savedProfile.idFrontUrl,
      idBackUrl: savedProfile.idBackUrl,
    })
    expect(await screen.findByText("********4321")).toBeInTheDocument()
  })

  it("hồ sơ đã khóa chỉ hiển thị, không có ô nhập hay nút lưu", async () => {
    useApi({ profile: { ...savedProfile, locked: true } })
    render(<OwnerProfilePage />)

    expect(
      await screen.findByText(/Hồ sơ chủ đã khóa vì bạn có cửa hàng/)
    ).toBeInTheDocument()
    expect(screen.getByText("********7890")).toBeInTheDocument()
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Lưu hồ sơ chủ" })
    ).not.toBeInTheDocument()
  })

  it("báo trùng số CCCD tại ô CCCD", async () => {
    useApi({ profile: emptyProfile })
    mockUploads()
    server.use(
      http.put(`${API}/seller/owner-profile`, () =>
        HttpResponse.json(
          { error: { code: "OWNER_ID_TAKEN", message: "taken" } },
          { status: 409 }
        )
      )
    )
    render(<OwnerProfilePage />)
    await screen.findByText("Loại hình nộp thuế")
    type(/Số CCCD/, "001099012345")
    chooseFile("Ảnh CCCD mặt trước")
    await screen.findByRole("img", { name: "Xem trước tệp 1" })
    chooseFile("Ảnh CCCD mặt sau")
    await waitFor(() =>
      expect(
        screen.getAllByRole("img", { name: "Xem trước tệp 1" })
      ).toHaveLength(2)
    )
    fireEvent.click(screen.getByRole("button", { name: "Lưu hồ sơ chủ" }))
    await waitFor(() =>
      expect(
        screen.getAllByText("Số CCCD đã được đăng ký cho người bán khác.")
      ).toHaveLength(2)
    )
    expect(screen.getByLabelText(/Số CCCD/)).toHaveAttribute(
      "aria-invalid",
      "true"
    )
  })
})
