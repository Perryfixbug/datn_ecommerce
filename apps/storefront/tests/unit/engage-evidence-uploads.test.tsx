import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { ComplaintForm } from "@/components/engage/complaint-form"
import { ReportProductButton } from "@/components/engage/report-product-button"
import { SupportCaseDetail } from "@/components/engage/support-detail"

import base from "../../messages/vi.json"
import engage from "../../messages/vi/engage.json"
import { server } from "../mocks/server"
import { chooseImage, mockImageUploads, uploadedUrl } from "../mocks/uploads"
import { fireEvent, renderWithProviders, screen, waitFor } from "../test-utils"

const push = vi.fn()

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push }),
}))

// Radix Select (lý do báo cáo) cần vài API con trỏ/cuộn mà jsdom chưa có.
beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.releasePointerCapture ??= () => undefined
  Element.prototype.scrollIntoView ??= () => undefined
})

const API = "http://localhost:3000/api/v1"

function renderEngage(ui: ReactNode) {
  return renderWithProviders(
    <NextIntlClientProvider
      locale="vi"
      messages={{ ...base, ...engage }}
      timeZone="Asia/Ho_Chi_Minh"
    >
      {ui}
    </NextIntlClientProvider>
  )
}

describe("khiếu nại mới", () => {
  it("gửi URL ảnh đã tải lên trong evidenceUrls", async () => {
    const { signatureBodies } = mockImageUploads("khieu-nai")
    let body: unknown
    server.use(
      http.post(`${API}/complaints`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(
          { caseId: "complaint:1", caseCode: "DS0001-1" },
          { status: 201 }
        )
      })
    )
    renderEngage(<ComplaintForm />)

    fireEvent.change(screen.getByLabelText("Mã đơn hàng"), {
      target: { value: "500" },
    })
    fireEvent.change(screen.getByLabelText("Nội dung khiếu nại"), {
      target: { value: "Giao thiếu chân ghế" },
    })
    chooseImage("Ảnh bằng chứng (không bắt buộc)")
    expect(
      await screen.findByRole("img", { name: "Xem trước ảnh 1" })
    ).toHaveAttribute("src", uploadedUrl("khieu-nai", 1))
    fireEvent.click(screen.getByRole("button", { name: "Gửi khiếu nại" }))

    await waitFor(() =>
      expect(body).toEqual({
        orderId: "500",
        content: "Giao thiếu chân ghế",
        evidenceUrls: [uploadedUrl("khieu-nai", 1)],
      })
    )
    // Khiếu nại chưa có mã hồ sơ: ảnh vào thư mục tạm.
    expect(signatureBodies).toEqual([{ purpose: "evidence" }])
  })
})

describe("báo cáo sản phẩm", () => {
  it("gửi URL ảnh đã tải lên trong evidenceUrls", async () => {
    const { signatureBodies } = mockImageUploads("bao-cao")
    let body: unknown
    server.use(
      http.post(`${API}/reports`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(
          { caseId: "report:1", caseCode: "BC0001" },
          { status: 201 }
        )
      })
    )
    renderEngage(<ReportProductButton productId="100" />)

    fireEvent.click(screen.getByRole("button", { name: "Báo cáo sản phẩm" }))
    fireEvent.keyDown(await screen.findByRole("combobox", { name: "Lý do" }), {
      key: "Enter",
    })
    fireEvent.click(screen.getByRole("option", { name: "Hàng giả, hàng nhái" }))
    fireEvent.change(screen.getByLabelText("Mô tả"), {
      target: { value: "Logo khác hàng chính hãng" },
    })
    chooseImage("Ảnh bằng chứng (không bắt buộc)")
    expect(
      await screen.findByRole("img", { name: "Xem trước ảnh 1" })
    ).toHaveAttribute("src", uploadedUrl("bao-cao", 1))
    fireEvent.click(screen.getByRole("button", { name: "Gửi báo cáo" }))

    await waitFor(() =>
      expect(body).toEqual({
        productId: "100",
        reason: "HangGia",
        description: "Logo khác hàng chính hãng",
        evidenceUrls: [uploadedUrl("bao-cao", 1)],
      })
    )
    expect(signatureBodies).toEqual([{ purpose: "evidence" }])
  })
})

describe("bổ sung bằng chứng cho hồ sơ", () => {
  const detail = {
    caseId: "report:9",
    caseCode: "BC0009",
    kind: "report",
    status: "ChoXuLy",
    subject: {
      orderId: null,
      orderCode: null,
      storeId: null,
      storeCode: null,
      storeName: null,
      productId: "100",
      productCode: null,
      productName: "Ghế gỗ",
    },
    createdAt: "2026-11-20T10:00:00.000Z",
    closedAt: null,
    reportReason: "HangGia",
    content: "Hàng giả",
    canAddEvidence: true,
    // Đã có 5 URL: hồ sơ chỉ còn nhận thêm 1 (tối đa 6 cho cả hồ sơ).
    evidence: [
      {
        submittedBy: "NguoiMua",
        note: null,
        urls: [1, 2, 3, 4, 5].map((n) => `https://cdn.example/${n}.jpg`),
        submittedAt: "2026-11-20T10:00:00.000Z",
      },
    ],
    outcome: null,
    resolutionReason: null,
    history: [],
  }

  it("tải ảnh vào thư mục hồ sơ và gửi URL trong evidenceUrls", async () => {
    const { signatureBodies } = mockImageUploads("bo-sung")
    let body: unknown
    server.use(
      http.get(`${API}/support/cases/by-code/BC0009`, () =>
        HttpResponse.json(detail)
      ),
      http.post(
        `${API}/support/cases/:caseId/evidence`,
        async ({ request }) => {
          body = await request.json()
          return HttpResponse.json(detail, { status: 201 })
        }
      )
    )
    renderEngage(<SupportCaseDetail caseCode="BC0009" />)
    await screen.findByRole("button", { name: "Chọn ảnh" })

    chooseImage("Ảnh bằng chứng")
    expect(
      await screen.findByRole("img", { name: "Xem trước ảnh 1" })
    ).toHaveAttribute("src", uploadedUrl("bo-sung", 1))
    expect(screen.getByText("Đã đạt tối đa 1 ảnh.")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Bổ sung bằng chứng" }))

    await waitFor(() =>
      expect(body).toEqual({ evidenceUrls: [uploadedUrl("bo-sung", 1)] })
    )
    expect(signatureBodies).toEqual([
      { purpose: "evidence", caseCode: "BC0009" },
    ])
  })
})
