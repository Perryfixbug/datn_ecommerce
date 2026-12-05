import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"

import {
  infoChangeRows,
  type StoreInfoChange,
} from "@/components/admin-ops/ops-helpers"
import {
  InfoChangeCard,
  InfoChangeList,
} from "@/components/admin-ops/store-info-changes"
import messages from "@/messages/vi/adminOps.json"

import { server } from "../mocks/server"
import { fireEvent, renderWithProviders, screen, waitFor } from "../test-utils"

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}))

const API = "http://localhost:3000/api/v1/admin/stores"

const change: StoreInfoChange = {
  changeId: "500",
  storeId: "10",
  storeCode: "CH10",
  current: {
    name: "Nội thất",
    phone: "0900000000",
    province: "Thành phố Hà Nội",
    ward: "Phường Ba Đình",
    address: "Số 10",
  },
  requested: {
    name: "Nội thất Mới",
    phone: null,
    province: "Thành phố Hà Nội",
    ward: "Phường Hoàn Kiếm",
    address: "Số 5",
  },
  submittedAt: "2026-12-03T02:00:00Z",
}

function renderIntl(ui: ReactNode) {
  return renderWithProviders(
    <NextIntlClientProvider
      locale="vi"
      messages={messages}
      timeZone="Asia/Ho_Chi_Minh"
    >
      {ui}
    </NextIntlClientProvider>
  )
}

describe("yêu cầu đổi thông tin gian hàng", () => {
  it("chỉ liệt kê trường đổi, địa chỉ ghép chi tiết, xã, tỉnh", () => {
    expect(infoChangeRows(change)).toEqual([
      { field: "name", current: "Nội thất", requested: "Nội thất Mới" },
      {
        field: "address",
        current: "Số 10, Phường Ba Đình, Thành phố Hà Nội",
        requested: "Số 5, Phường Hoàn Kiếm, Thành phố Hà Nội",
      },
    ])
    expect(
      infoChangeRows({
        ...change,
        requested: {
          name: null,
          phone: "0912345678",
          province: null,
          ward: null,
          address: null,
        },
      })
    ).toEqual([
      { field: "phone", current: "0900000000", requested: "0912345678" },
    ])
  })

  it("thẻ duyệt: hiện cũ → mới, duyệt và từ chối kèm lý do", async () => {
    const calls: { path: string; body: unknown }[] = []
    server.use(
      http.post(`${API}/10/info-change/:action`, async ({ request }) => {
        calls.push({
          path: new URL(request.url).pathname,
          body: await request.json().catch(() => null),
        })
        return HttpResponse.json({
          storeId: "10",
          sellerId: "20",
          status: "HoatDong",
          verificationStatus: "DaXacMinh",
          updatedAt: "2026-12-03T03:00:00Z",
        })
      })
    )
    renderIntl(
      <InfoChangeCard storeId="10" storeName="Nội thất" change={change} />
    )
    expect(screen.getByText("Nội thất Mới")).toBeInTheDocument()
    expect(
      screen.getByText("Số 5, Phường Hoàn Kiếm, Thành phố Hà Nội")
    ).toBeInTheDocument()
    expect(screen.queryByText("Số điện thoại")).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Duyệt thay đổi" }))
    const dialog = await screen.findByRole("dialog")
    fireEvent.click(
      Array.from(dialog.querySelectorAll("button")).find(
        (button) => button.textContent === "Duyệt thay đổi"
      )!
    )
    await waitFor(() =>
      expect(calls[0]?.path).toBe(
        "/api/v1/admin/stores/10/info-change/approval"
      )
    )

    fireEvent.click(await screen.findByRole("button", { name: "Từ chối" }))
    const reject = await screen.findByRole("dialog")
    fireEvent.change(reject.querySelector("textarea")!, {
      target: { value: "Địa chỉ không khớp giấy tờ" },
    })
    fireEvent.click(
      Array.from(reject.querySelectorAll("button")).find(
        (button) => button.textContent === "Từ chối"
      )!
    )
    await waitFor(() =>
      expect(calls[1]).toEqual({
        path: "/api/v1/admin/stores/10/info-change/rejection",
        body: { reason: "Địa chỉ không khớp giấy tờ" },
      })
    )
  })

  it("danh sách chờ duyệt dẫn tới trang gian hàng; trống thì báo không có", async () => {
    server.use(
      http.get(`${API}/info-changes`, () =>
        HttpResponse.json({ items: [change], total: 1, nextCursor: null })
      )
    )
    const { unmount } = renderIntl(<InfoChangeList />)
    expect(await screen.findByText("CH10")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Xem & duyệt" })).toHaveAttribute(
      "href",
      "/stores/10"
    )
    unmount()

    server.use(
      http.get(`${API}/info-changes`, () =>
        HttpResponse.json({ items: [], total: 0, nextCursor: null })
      )
    )
    renderIntl(<InfoChangeList />)
    expect(
      await screen.findByText("Không có yêu cầu đổi thông tin nào đang chờ.")
    ).toBeInTheDocument()
  })
})
