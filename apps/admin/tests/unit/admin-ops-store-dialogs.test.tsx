import * as admin from "@shared/api-contract/admin"
import { NextIntlClientProvider, useTranslations } from "next-intl"
import { describe, expect, it, vi } from "vitest"

import { ConfirmDialog, ReasonDialog } from "@/components/admin-ops/ops-ui"
import messages from "@/messages/vi/adminOps.json"

import { render, screen } from "../test-utils"

// Dựng hộp thoại khóa/mở khóa gian hàng bằng đúng khóa thông điệp màn hình dùng.
function LockDialog() {
  const t = useTranslations("adminOps.storeReview")
  return (
    <ReasonDialog
      open
      title={t("lockDialog.title")}
      description={t("lockDialog.description", { name: "Nhà Gỗ" })}
      notice={t("lockDialog.notice")}
      confirmLabel={t("actions.lock")}
      maxLength={admin.storesLockAdminStoreBodyReasonMax}
      pattern={admin.storesLockAdminStoreBodyReasonRegExp}
      pending={false}
      onConfirm={vi.fn()}
      onOpenChange={vi.fn()}
    />
  )
}

function UnlockDialog() {
  const t = useTranslations("adminOps.stores")
  return (
    <ConfirmDialog
      open
      title={t("unlockDialog.title")}
      description={t("unlockDialog.description", { name: "Nhà Gỗ" })}
      confirmLabel={t("actions.unlock")}
      pending={false}
      onConfirm={vi.fn()}
      onOpenChange={vi.fn()}
    />
  )
}

function renderIntl(ui: React.ReactElement) {
  return render(
    <NextIntlClientProvider
      locale="vi"
      messages={messages}
      timeZone="Asia/Ho_Chi_Minh"
    >
      {ui}
    </NextIntlClientProvider>
  )
}

describe("hộp thoại khóa/mở khóa gian hàng (R-20, R-07)", () => {
  it("cảnh báo hủy và hoàn đơn Chờ xác nhận/Đang chuẩn bị, đơn Đang giao tiếp tục", () => {
    renderIntl(<LockDialog />)
    const notice = screen.getByRole("note")
    expect(notice).toHaveTextContent("Chờ xác nhận")
    expect(notice).toHaveTextContent("Đang chuẩn bị")
    expect(notice).toHaveTextContent("hoàn toàn bộ tiền vào Ví Anhà")
    expect(notice).toHaveTextContent("Đơn Đang giao vẫn tiếp tục giao")
    expect(
      screen.getByRole("button", { name: "Khóa gian hàng" })
    ).toBeInTheDocument()
  })

  it("mở khóa đưa gian hàng về Tạm đóng để người bán tự mở lại", () => {
    renderIntl(<UnlockDialog />)
    expect(
      screen.getByText(/sẽ chuyển về Tạm đóng\. Người bán tự mở lại/)
    ).toBeInTheDocument()
    expect(screen.queryByRole("note")).not.toBeInTheDocument()
  })
})
