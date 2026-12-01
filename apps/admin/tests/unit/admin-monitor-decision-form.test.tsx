import type { CasesGetAdminCaseQueryResult } from "@shared/api-client/admin"
import userEvent from "@testing-library/user-event"
import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import { describe, expect, it } from "vitest"

import { CaseDecisionPanel } from "@/components/admin-monitor/case-decision-form"
import messages from "@/messages/vi/adminMonitor.json"

import { server } from "../mocks/server"
import { renderWithProviders, screen, waitFor } from "../test-utils"

const DECISION_URL =
  "http://localhost:3000/api/v1/admin/return-disputes/:disputeId/decision"

const dispute: CasesGetAdminCaseQueryResult = {
  caseId: "dispute:11:22",
  kind: "dispute",
  status: "ChoXuLy",
  requesterId: "5",
  requesterName: "Nguyễn An",
  orderId: "11",
  storeId: "22",
  productId: null,
  createdAt: "2026-11-01T02:00:00Z",
  closedAt: null,
  evidenceCount: 2,
  content: "Shop từ chối hoàn",
  evidence: null,
  evidenceEntries: [],
  returnRequest: null,
  outcome: null,
  reason: null,
  handlerId: null,
  history: [],
}

function renderPanel() {
  return renderWithProviders(
    <NextIntlClientProvider
      locale="vi"
      messages={messages}
      timeZone="Asia/Ho_Chi_Minh"
    >
      <CaseDecisionPanel record={dispute} />
    </NextIntlClientProvider>
  )
}

async function decideBuyerWins() {
  const user = userEvent.setup()
  await user.click(screen.getByRole("radio", { name: /Người mua thắng/ }))
  await user.type(
    screen.getByLabelText(/Căn cứ quyết định/),
    "Ảnh cho thấy hàng lỗi"
  )
  await user.click(screen.getByRole("button", { name: "Gửi kết quả" }))
  await user.click(await screen.findByRole("button", { name: "Xác nhận" }))
}

describe("CaseDecisionPanel – tranh chấp hoàn hàng (R-24)", () => {
  it("mô tả hai kết quả phân xử, không có hoàn một phần", () => {
    renderPanel()
    expect(screen.getAllByRole("radio")).toHaveLength(2)
    expect(
      screen.getByText(
        "Người mua gửi hàng về trong 7 ngày, shop xác nhận nhận hàng rồi hoàn tiền vào Ví Anhà"
      )
    ).toBeInTheDocument()
    expect(
      screen.getByText("Từ chối hoàn, đơn chuyển Đã nhận và giải ngân cho shop")
    ).toBeInTheDocument()
  })

  it("gửi phán quyết và hiển thị trạng thái phiếu, đơn shop, hạn gửi trả", async () => {
    let body: unknown
    let disputeId: unknown
    server.use(
      http.post(DECISION_URL, async ({ request, params }) => {
        body = await request.json()
        disputeId = params.disputeId
        return HttpResponse.json({
          disputeId: "dispute:11:22",
          status: "DaPhanQuyet",
          outcome: "NguoiMuaThang",
          reason: "Ảnh cho thấy hàng lỗi",
          handlerId: "7",
          decidedAt: "2026-11-05T02:00:00Z",
          returnStatus: "ChoGuiTra",
          storeOrderStatus: "DangHoanHang",
          buyerShipDeadlineAt: "2026-11-12T02:00:00Z",
        })
      })
    )
    renderPanel()
    await decideBuyerWins()

    expect(
      await screen.findByText("Đã phân xử: Người mua thắng")
    ).toBeInTheDocument()
    expect(body).toEqual({
      outcome: "NguoiMuaThang",
      reason: "Ảnh cho thấy hàng lỗi",
    })
    expect(disputeId).toBe("dispute:11:22")
    expect(screen.getByText("Chờ gửi trả")).toBeInTheDocument()
    expect(screen.getByText("Đang hoàn hàng")).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Gửi kết quả" })
    ).not.toBeInTheDocument()
  })

  it("giữ form khi máy chủ trả 409 và không hiển thị kết quả", async () => {
    server.use(
      http.post(DECISION_URL, () =>
        HttpResponse.json(
          { error: { code: "CONFLICT", message: "Đã xử lý" } },
          { status: 409 }
        )
      )
    )
    renderPanel()
    await decideBuyerWins()

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Gửi kết quả" })).toBeEnabled()
    )
    expect(screen.queryByText(/Đã phân xử/)).not.toBeInTheDocument()
  })
})
