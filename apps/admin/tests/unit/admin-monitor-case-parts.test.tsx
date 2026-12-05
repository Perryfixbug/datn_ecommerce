import type { CasesGetAdminCaseQueryResult } from "@shared/api-client/admin"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { describe, expect, it } from "vitest"

import {
  CaseEvidenceSection,
  DisputeDecisionSummary,
  ReturnRequestBlock,
} from "@/components/admin-monitor/case-parts"
import monitorMessages from "@/messages/vi/adminMonitor.json"
import shellMessages from "@/messages/vi/adminShell.json"

import { render, screen, within } from "../test-utils"

const messages = { ...monitorMessages, ...shellMessages }

type CaseDetail = CasesGetAdminCaseQueryResult
type Evidence = CaseDetail["evidenceEntries"][number]
type ReturnRequest = NonNullable<CaseDetail["returnRequest"]>

function Intl({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider
      locale="vi"
      messages={messages}
      timeZone="Asia/Ho_Chi_Minh"
    >
      {children}
    </NextIntlClientProvider>
  )
}

const evidence = (overrides: Partial<Evidence>): Evidence => ({
  evidenceId: "1",
  submittedBy: "NguoiMua",
  submitterId: "10",
  source: "TaoHoSo",
  note: null,
  urls: [],
  submittedAt: "2026-11-01T02:00:00Z",
  ...overrides,
})

describe("CaseEvidenceSection", () => {
  it("nhóm bằng chứng theo bên gửi với nguồn, ghi chú và liên kết an toàn", () => {
    render(
      <Intl>
        <CaseEvidenceSection
          legacyEvidence="https://legacy.vn/cu.jpg"
          entries={[
            evidence({
              evidenceId: "2",
              submittedBy: "CuaHang",
              source: "TuChoi",
              note: "Hàng nguyên vẹn khi giao",
              urls: ["https://cdn.anha.vn/shop.jpg", "javascript:alert(1)"],
            }),
            evidence({
              evidenceId: "1",
              note: "Bàn bị nứt mặt",
              urls: ["https://cdn.anha.vn/buyer.jpg"],
            }),
            evidence({
              evidenceId: "3",
              submittedBy: "NhanVien",
              source: "BoSung",
              note: "Yêu cầu shop bổ sung video đóng gói",
            }),
          ]}
        />
      </Intl>
    )

    const buyer = screen.getByRole("region", { name: "Người mua" })
    expect(within(buyer).getByText("Tạo hồ sơ")).toBeInTheDocument()
    expect(within(buyer).getByText("Bàn bị nứt mặt")).toBeInTheDocument()
    // Chỉ hiện ảnh thu nhỏ, không có liên kết hay chữ chứa đường dẫn tệp.
    expect(
      within(buyer).getByRole("button", { name: "Bằng chứng 1" })
    ).toBeInTheDocument()
    expect(buyer.querySelector("img")).toHaveAttribute(
      "src",
      "https://cdn.anha.vn/buyer.jpg"
    )
    expect(within(buyer).queryByRole("link")).not.toBeInTheDocument()
    expect(buyer).not.toHaveTextContent("cdn.anha.vn")

    const store = screen.getByRole("region", { name: "Cửa hàng" })
    expect(within(store).getByText("Từ chối")).toBeInTheDocument()
    expect(
      within(store).getAllByRole("button", { name: /Bằng chứng/ })
    ).toHaveLength(1)
    expect(within(store).queryByRole("link")).not.toBeInTheDocument()
    expect(store).not.toHaveTextContent("javascript:alert(1)")

    const staff = screen.getByRole("region", { name: "Nhân viên" })
    expect(within(staff).getByText("Bổ sung")).toBeInTheDocument()

    // Bằng chứng văn bản cũ bị ẩn khi đã có BangChungHoSo.
    expect(screen.queryByText(/legacy\.vn/)).not.toBeInTheDocument()
    expect(
      screen.queryByRole("link", { name: /legacy/ })
    ).not.toBeInTheDocument()
  })

  it("hiển thị bằng chứng văn bản cũ khi chưa có lần gửi nào", () => {
    render(
      <Intl>
        <CaseEvidenceSection
          entries={[]}
          legacyEvidence="https://legacy.vn/cu.jpg"
        />
      </Intl>
    )
    expect(
      screen.getByRole("button", { name: "Bằng chứng 1" })
    ).toBeInTheDocument()
    expect(document.querySelector("img")).toHaveAttribute(
      "src",
      "https://legacy.vn/cu.jpg"
    )
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
    expect(screen.queryByText(/legacy\.vn/)).not.toBeInTheDocument()
    expect(screen.queryByRole("region")).not.toBeInTheDocument()
  })

  it("báo không có bằng chứng khi cả hai nguồn rỗng", () => {
    render(
      <Intl>
        <CaseEvidenceSection entries={[]} legacyEvidence={null} />
      </Intl>
    )
    expect(
      screen.getByText("Không có bằng chứng đính kèm.")
    ).toBeInTheDocument()
  })
})

const returnRequest = (overrides: Partial<ReturnRequest>): ReturnRequest => ({
  returnCode: "HH-0001",
  status: "DangTranhChap",
  reason: "Sản phẩm lỗi",
  description: "Chân ghế bị gãy",
  evidenceUrls: ["https://cdn.anha.vn/r1.jpg"],
  returnShippingFeeBearer: "NguoiBan",
  requestedAt: "2026-11-01T02:00:00Z",
  sellerResponseDeadlineAt: "2026-11-04T02:00:00Z",
  respondedAt: "2026-11-02T02:00:00Z",
  buyerShipDeadlineAt: null,
  refusal: {
    reason: "Hàng đã qua sử dụng",
    evidenceUrls: [],
    refusedAt: "2026-11-02T02:00:00Z",
  },
  ...overrides,
})

describe("ReturnRequestBlock", () => {
  it("hiển thị yêu cầu của người mua, các hạn và lời từ chối của shop", () => {
    render(
      <Intl>
        <ReturnRequestBlock request={returnRequest({})} />
      </Intl>
    )
    expect(screen.getByText("HH-0001")).toBeInTheDocument()
    expect(screen.getByText("Đang tranh chấp")).toBeInTheDocument()
    expect(screen.getByText("Sản phẩm lỗi")).toBeInTheDocument()
    expect(screen.getByText("Chân ghế bị gãy")).toBeInTheDocument()
    expect(screen.getByText("Hạn shop phản hồi")).toBeInTheDocument()
    expect(screen.getByText("Chưa tới bước gửi trả")).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Bằng chứng 1" })
    ).toBeInTheDocument()
    expect(screen.queryByText(/cdn\.anha\.vn/)).not.toBeInTheDocument()
    expect(screen.getByText("Cửa hàng từ chối hoàn")).toBeInTheDocument()
    expect(screen.getByText("Hàng đã qua sử dụng")).toBeInTheDocument()
    expect(screen.getByText("Không có tệp đính kèm.")).toBeInTheDocument()
  })

  it("ghi nhận dữ liệu cũ chưa có bên chịu phí và chưa có lời từ chối", () => {
    render(
      <Intl>
        <ReturnRequestBlock
          request={returnRequest({
            returnShippingFeeBearer: null,
            refusal: null,
            evidenceUrls: [],
          })}
        />
      </Intl>
    )
    expect(screen.getByText("Chưa ghi nhận")).toBeInTheDocument()
    expect(screen.queryByText("Cửa hàng từ chối hoàn")).not.toBeInTheDocument()
  })
})

describe("DisputeDecisionSummary", () => {
  it("hiển thị trạng thái phiếu, đơn shop và hạn gửi trả khi người mua thắng", () => {
    render(
      <Intl>
        <DisputeDecisionSummary
          result={{
            disputeId: "dispute:1:2",
            status: "DaPhanQuyet",
            outcome: "NguoiMuaThang",
            reason: "Đủ căn cứ",
            handlerId: "7",
            decidedAt: "2026-11-05T02:00:00Z",
            returnStatus: "ChoGuiTra",
            storeOrderStatus: "DangHoanHang",
            buyerShipDeadlineAt: "2026-11-12T02:00:00Z",
          }}
        />
      </Intl>
    )
    expect(screen.getByText("Đã phân xử: Người mua thắng")).toBeInTheDocument()
    expect(screen.getByText("Chờ gửi trả")).toBeInTheDocument()
    expect(screen.getByText("Đang hoàn hàng")).toBeInTheDocument()
    expect(screen.queryByText("Không áp dụng")).not.toBeInTheDocument()
  })

  it("không có hạn gửi trả khi người bán thắng", () => {
    render(
      <Intl>
        <DisputeDecisionSummary
          result={{
            disputeId: "dispute:1:2",
            status: "DaPhanQuyet",
            outcome: "NguoiBanThang",
            reason: "Shop đủ bằng chứng",
            handlerId: "7",
            decidedAt: "2026-11-05T02:00:00Z",
            returnStatus: "TuChoi",
            storeOrderStatus: "DaNhan",
            buyerShipDeadlineAt: null,
          }}
        />
      </Intl>
    )
    expect(screen.getByText("Đã phân xử: Người bán thắng")).toBeInTheDocument()
    expect(screen.getByText("Từ chối")).toBeInTheDocument()
    expect(screen.getByText("Đã nhận")).toBeInTheDocument()
    expect(screen.getByText("Không áp dụng")).toBeInTheDocument()
  })
})
