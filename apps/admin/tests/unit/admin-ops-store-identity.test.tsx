import userEvent from "@testing-library/user-event"
import { NextIntlClientProvider } from "next-intl"
import { describe, expect, it } from "vitest"

import type { StoreDetail } from "@/components/admin-ops/ops-helpers"
import { StoreIdentity } from "@/components/admin-ops/store-identity"
import messages from "@/messages/vi/adminOps.json"

import { render, screen, within } from "../test-utils"

type Verification = StoreDetail["verification"]

const verification = (overrides: Partial<Verification>): Verification => ({
  taxType: "CaNhan",
  companyName: null,
  taxCode: "0312345678",
  idNumberMasked: "********7890",
  idFrontUrl: null,
  idBackUrl: null,
  rejectionReason: null,
  submittedAt: "2026-11-20T02:00:00Z",
  reviewedAt: null,
  ...overrides,
})

function renderIdentity(value: Verification) {
  return render(
    <NextIntlClientProvider
      locale="vi"
      messages={messages}
      timeZone="Asia/Ho_Chi_Minh"
    >
      <StoreIdentity verification={value} />
    </NextIntlClientProvider>
  )
}

describe("StoreIdentity", () => {
  it("hiện số CCCD đã che và ảnh hai mặt cho người có quyền duyệt", async () => {
    const user = userEvent.setup()
    renderIdentity(
      verification({
        idFrontUrl: "https://cdn.anha.vn/cccd/front.jpg",
        idBackUrl: "https://cdn.anha.vn/cccd/back.jpg",
      })
    )

    expect(screen.getByText("********7890")).toBeInTheDocument()
    expect(screen.getByRole("img", { name: "Mặt trước" })).toHaveAttribute(
      "src",
      "https://cdn.anha.vn/cccd/front.jpg"
    )
    expect(screen.getByRole("img", { name: "Mặt sau" })).toHaveAttribute(
      "src",
      "https://cdn.anha.vn/cccd/back.jpg"
    )
    expect(screen.queryByRole("note")).not.toBeInTheDocument()

    await user.click(
      screen.getByRole("button", { name: "Phóng to ảnh CCCD mặt sau" })
    )
    const dialog = await screen.findByRole("dialog")
    expect(within(dialog).getByRole("img", { name: "Mặt sau" })).toBeVisible()
    expect(
      within(dialog).getByRole("link", { name: "Mở trong tab mới" })
    ).toHaveAttribute("href", "https://cdn.anha.vn/cccd/back.jpg")
  })

  it("báo không có ảnh khi API trả null cho người không có quyền", () => {
    renderIdentity(verification({}))

    expect(screen.getByText("********7890")).toBeInTheDocument()
    expect(screen.queryByRole("img")).not.toBeInTheDocument()
    expect(screen.getAllByText("Không có ảnh")).toHaveLength(2)
    expect(screen.getByRole("note")).toHaveTextContent(
      "chỉ hiển thị cho nhân viên có quyền duyệt"
    )
  })

  it("bỏ qua URL không phải http(s) và hiện gạch khi chưa lưu số CCCD", () => {
    renderIdentity(
      verification({
        idNumberMasked: null,
        idFrontUrl: "javascript:alert(1)",
        idBackUrl: "https://cdn.anha.vn/cccd/back.jpg",
      })
    )

    expect(screen.getByText("—")).toBeInTheDocument()
    expect(screen.queryByRole("img", { name: "Mặt trước" })).toBeNull()
    expect(screen.getByRole("img", { name: "Mặt sau" })).toBeInTheDocument()
  })
})
