import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { expect, it, vi } from "vitest"

import { ReturnRequestDialog } from "@/components/commerce/return-request-dialog"

import base from "../../messages/vi.json"
import commerce from "../../messages/vi/commerce.json"
import { chooseImage, mockImageUploads, uploadedUrl } from "../mocks/uploads"
import { fireEvent, renderWithProviders, screen, waitFor } from "../test-utils"

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}))

function renderDialog(onSubmit: (body: unknown) => void) {
  return renderWithProviders(
    <NextIntlClientProvider
      locale="vi"
      messages={{ ...base, ...commerce }}
      timeZone="Asia/Ho_Chi_Minh"
    >
      <ReturnRequestDialog
        open
        storeOrderCode="DS0001"
        deadline="20/12/2026"
        pending={false}
        error={undefined}
        onClose={() => undefined}
        onSubmit={onSubmit}
      />
    </NextIntlClientProvider>
  )
}

function fillText() {
  fireEvent.change(screen.getByLabelText("Lý do hoàn hàng"), {
    target: { value: " Hàng lỗi " },
  })
  fireEvent.change(screen.getByLabelText("Mô tả chi tiết"), {
    target: { value: "Chân ghế bị nứt" },
  })
  fireEvent.click(screen.getByRole("radio", { name: /Cửa hàng/ }))
}

it("gửi URL ảnh bằng chứng đã tải lên trong body yêu cầu hoàn hàng", async () => {
  const { signatureBodies } = mockImageUploads("hoan")
  const onSubmit = vi.fn()
  renderDialog(onSubmit)

  fillText()
  chooseImage("Ảnh bằng chứng")
  expect(
    await screen.findByRole("img", { name: "Xem trước ảnh 1" })
  ).toHaveAttribute("src", uploadedUrl("hoan", 1))
  fireEvent.click(screen.getByRole("button", { name: "Gửi yêu cầu" }))

  await waitFor(() =>
    expect(onSubmit).toHaveBeenCalledWith({
      reason: "Hàng lỗi",
      description: "Chân ghế bị nứt",
      evidenceUrls: [uploadedUrl("hoan", 1)],
      returnShippingFeeBearer: "NguoiBan",
    })
  )
  // Phiếu hoàn chưa có mã: xin chữ ký không kèm ngữ cảnh (thư mục tạm).
  expect(signatureBodies).toEqual([{ purpose: "evidence" }])
})

it("bắt buộc có ít nhất một ảnh bằng chứng", () => {
  const onSubmit = vi.fn()
  renderDialog(onSubmit)

  fillText()
  fireEvent.click(screen.getByRole("button", { name: "Gửi yêu cầu" }))

  expect(screen.getByRole("alert")).toHaveTextContent("Cần 1–6 ảnh bằng chứng.")
  expect(screen.getByRole("button", { name: "Chọn ảnh" })).toHaveAttribute(
    "aria-invalid",
    "true"
  )
  expect(onSubmit).not.toHaveBeenCalled()
})
