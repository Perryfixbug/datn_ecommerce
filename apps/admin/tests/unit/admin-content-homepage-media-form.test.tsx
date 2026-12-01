import { fireEvent } from "@testing-library/react"
import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { HomepageMediaForm } from "@/components/admin-content/homepage-media-form"
import { signatureName } from "@/components/admin-content/homepage-upload-helpers"
import { useHomepageActions } from "@/components/admin-content/use-homepage-actions"
import messages from "@/messages/vi/adminContent.json"

import { server } from "../mocks/server"
import { renderWithProviders, screen, waitFor } from "../test-utils"

// Switch (Radix) đo kích thước bằng ResizeObserver mà jsdom chưa có.
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
})

const API = "http://localhost:3000/api/v1/admin"
const UPLOAD_URL = "https://api.cloudinary.com/v1_1/demo/image/upload"
const SECURE_URL =
  "https://res.cloudinary.com/demo/image/upload/v1/anha/trang-chu/banner-sale.png"

function Harness({ onDone }: { onDone: () => void }) {
  const actions = useHomepageActions()
  return (
    <HomepageMediaForm
      kind="banner"
      version={3}
      actions={actions}
      onDone={onDone}
    />
  )
}

function renderForm(onDone = vi.fn()) {
  renderWithProviders(
    <NextIntlClientProvider
      locale="vi"
      messages={messages}
      timeZone="Asia/Ho_Chi_Minh"
    >
      <Harness onDone={onDone} />
    </NextIntlClientProvider>
  )
  return onDone
}

function mockUpload() {
  const signatureBodies: unknown[] = []
  server.use(
    http.post(`${API}/uploads/signature`, async ({ request }) => {
      signatureBodies.push(await request.json())
      return HttpResponse.json({
        uploadUrl: UPLOAD_URL,
        cloudName: "demo",
        apiKey: "123456",
        timestamp: 1_700_000_000,
        signature: "abc123",
        publicId: "anha/trang-chu/banner-sale-x1",
        resourceType: "image",
        deliveryType: "upload",
        allowedFormats: ["jpg", "jpeg", "png", "webp"],
        maxBytes: 5 * 1024 * 1024,
      })
    }),
    http.post(UPLOAD_URL, () => HttpResponse.json({ secure_url: SECURE_URL }))
  )
  return signatureBodies
}

function fillText() {
  fireEvent.change(screen.getByLabelText(/Tiêu đề/), {
    target: { value: "  Sale   cuối năm " },
  })
  fireEvent.change(screen.getByLabelText(/Liên kết/), {
    target: { value: "/khuyen-mai/cuoi-nam" },
  })
}

describe("HomepageMediaForm – ảnh banner tải lên", () => {
  it("gửi secure_url Cloudinary làm imageUrl khi lưu banner", async () => {
    const signatureBodies = mockUpload()
    let body: unknown
    server.use(
      http.post(`${API}/homepage/banners`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ version: 4 }, { status: 201 })
      })
    )
    const onDone = renderForm()

    fillText()
    fireEvent.change(screen.getByLabelText("Ảnh", { selector: "input" }), {
      target: {
        files: [
          new File([new Uint8Array(1024)], "banner.png", { type: "image/png" }),
        ],
      },
    })
    expect(
      await screen.findByRole("img", { name: "Ảnh xem trước" })
    ).toHaveAttribute("src", SECURE_URL)
    fireEvent.click(screen.getByRole("button", { name: "Lưu banner" }))

    await waitFor(() =>
      expect(body).toEqual({
        version: 3,
        title: "Sale   cuối năm",
        targetUrl: "/khuyen-mai/cuoi-nam",
        imageUrl: SECURE_URL,
        enabled: true,
        startsAt: null,
        endsAt: null,
      })
    )
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(signatureBodies).toEqual([
      { purpose: "homepage-media", name: "Sale cuối năm" },
    ])
  })

  it("báo thiếu ảnh khi lưu mà chưa tải ảnh", async () => {
    renderForm()

    fillText()
    fireEvent.click(screen.getByRole("button", { name: "Lưu banner" }))

    expect(await screen.findByText("Tải ảnh lên")).toBeInTheDocument()
    // Nhãn "Ảnh" của form trỏ tới nút chọn ảnh (htmlFor).
    expect(screen.getByRole("button", { name: /^Ảnh/ })).toHaveAttribute(
      "aria-invalid",
      "true"
    )
  })
})

describe("signatureName", () => {
  it("gộp khoảng trắng, cắt 60 ký tự và bỏ tiêu đề rỗng", () => {
    expect(signatureName("  Sale   cuối  năm ")).toBe("Sale cuối năm")
    expect(signatureName("a".repeat(80))).toHaveLength(60)
    expect(signatureName("   ")).toBeUndefined()
  })
})
