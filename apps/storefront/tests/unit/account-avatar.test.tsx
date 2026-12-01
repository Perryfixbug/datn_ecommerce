import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { AccountCover } from "@/components/account/account-cover"
import { ShopAccountMenu } from "@/components/shop/shop-account-menu"

import base from "../../messages/vi.json"
import account from "../../messages/vi/account.json"
import shop from "../../messages/vi/shop.json"
import { server } from "../mocks/server"
import { chooseImage, mockImageUploads, uploadedUrl } from "../mocks/uploads"
import { fireEvent, renderWithProviders, screen, waitFor } from "../test-utils"

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock("sonner", () => ({ toast }))

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))

const API = "http://localhost:3000/api/v1"
const SAVED = "https://res.cloudinary.com/demo/image/upload/v1/old.png"

const profile = (avatarUrl: string | null) => ({
  id: "7",
  name: "Nguyễn An",
  email: "an@example.test",
  phone: "0900000000",
  avatarUrl,
})

/** Hồ sơ giả trên máy chủ; PATCH /me ghi lại body và cập nhật ảnh. */
function mockProfile(initial: string | null) {
  const bodies: unknown[] = []
  let current = profile(initial)
  server.use(
    http.get(`${API}/me`, () => HttpResponse.json(current)),
    http.patch(`${API}/me`, async ({ request }) => {
      const body = (await request.json()) as { avatarUrl: string | null }
      bodies.push(body)
      current = profile(body.avatarUrl)
      return HttpResponse.json(current)
    })
  )
  return bodies
}

function renderAccount() {
  return renderWithProviders(
    <NextIntlClientProvider
      locale="vi"
      messages={{ ...base, ...account, ...shop }}
      timeZone="Asia/Ho_Chi_Minh"
    >
      <ShopAccountMenu name="Nguyễn An" />
      <AccountCover />
    </NextIntlClientProvider>
  )
}

const menuButton = () =>
  screen.getByRole("button", { name: "Tài khoản: Nguyễn An" })

beforeEach(() => {
  toast.success.mockReset()
  toast.error.mockReset()
})

describe("ảnh đại diện người mua", () => {
  it("chưa có ảnh: hiện chữ cái đầu, không có nút xóa và menu dùng biểu tượng", async () => {
    mockProfile(null)
    renderAccount()
    expect(await screen.findByText("NA")).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Xóa ảnh" })
    ).not.toBeInTheDocument()
    expect(menuButton().querySelector("img")).toBeNull()
    expect(screen.getByRole("button", { name: "Đổi ảnh" })).toBeEnabled()
  })

  it("đổi ảnh: xin chữ ký purpose avatar, tải lên rồi PATCH avatarUrl và cập nhật menu", async () => {
    const bodies = mockProfile(null)
    const { signatureBodies } = mockImageUploads("avatar")
    renderAccount()
    await screen.findByText("NA")

    chooseImage("Chọn ảnh đại diện")

    expect(
      await screen.findByRole("img", { name: "Ảnh đại diện của Nguyễn An" })
    ).toHaveAttribute("src", uploadedUrl("avatar", 1))
    expect(signatureBodies).toEqual([{ purpose: "avatar" }])
    expect(bodies).toEqual([{ avatarUrl: uploadedUrl("avatar", 1) }])
    expect(menuButton().querySelector("img")).toHaveAttribute(
      "src",
      uploadedUrl("avatar", 1)
    )
    expect(toast.success).toHaveBeenCalledWith("Đã cập nhật ảnh đại diện.")
  })

  it("xóa ảnh gửi avatarUrl null và quay về chữ cái đầu", async () => {
    const bodies = mockProfile(SAVED)
    renderAccount()
    expect(
      await screen.findByRole("img", { name: "Ảnh đại diện của Nguyễn An" })
    ).toHaveAttribute("src", SAVED)
    await waitFor(() =>
      expect(menuButton().querySelector("img")).toHaveAttribute("src", SAVED)
    )

    fireEvent.click(screen.getByRole("button", { name: "Xóa ảnh" }))

    expect(await screen.findByText("NA")).toBeInTheDocument()
    expect(bodies).toEqual([{ avatarUrl: null }])
    expect(menuButton().querySelector("img")).toBeNull()
    expect(toast.success).toHaveBeenCalledWith("Đã xóa ảnh đại diện.")
  })

  it("tệp sai định dạng báo lỗi, không xin chữ ký và không PATCH", async () => {
    const bodies = mockProfile(null)
    const { signatureBodies } = mockImageUploads("avatar")
    renderAccount()
    await screen.findByText("NA")
    const input = screen.getByLabelText("Chọn ảnh đại diện", {
      selector: "input",
    })
    fireEvent.change(input, {
      target: { files: [new File(["x"], "a.gif", { type: "image/gif" })] },
    })
    await waitFor(() => expect(toast.error).toHaveBeenCalled())
    expect(String(toast.error.mock.calls[0]?.[0])).toContain(
      "Định dạng ảnh không được hỗ trợ"
    )
    expect(signatureBodies).toEqual([])
    expect(bodies).toEqual([])
  })

  it("máy chủ chưa cấu hình tải ảnh (503) thì báo lỗi, giữ hồ sơ", async () => {
    const bodies = mockProfile(null)
    server.use(
      http.post(`${API}/uploads/signature`, () =>
        HttpResponse.json(
          {
            error: {
              code: "UPLOAD_UNAVAILABLE",
              message: "Máy chủ chưa cấu hình tải ảnh/video",
            },
          },
          { status: 503 }
        )
      )
    )
    renderAccount()
    await screen.findByText("NA")
    chooseImage("Chọn ảnh đại diện")
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Chức năng tải ảnh chưa được cấu hình. Vui lòng thử lại sau."
      )
    )
    expect(bodies).toEqual([])
    expect(screen.getByText("NA")).toBeInTheDocument()
  })
})
