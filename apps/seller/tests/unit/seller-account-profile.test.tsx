import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { expect, it, vi } from "vitest"

import { SellerAccount } from "@/components/seller/seller-account"

import seller from "../../messages/vi/seller.json"
import { server } from "../mocks/server"
import { fireEvent, renderWithProviders, screen, waitFor } from "../test-utils"

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: unknown; children: ReactNode }) => (
    <a href={typeof href === "string" ? href : "#"}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}))

const API = "http://localhost:3000/api/v1"

const profile = {
  id: "7",
  name: "Trần Văn Bán",
  email: "seller@example.com",
  phone: "0900000777",
  birthDate: "1990-05-20",
  gender: "Nam",
}

function renderAccount() {
  const sent: unknown[] = []
  server.use(
    http.get(`${API}/seller/me`, () => HttpResponse.json(profile)),
    http.patch(`${API}/seller/me`, async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>
      sent.push(body)
      return HttpResponse.json({ ...profile, ...body })
    }),
    http.get(`${API}/seller/owner-profile`, () =>
      HttpResponse.json({
        completed: false,
        locked: false,
        taxType: null,
        companyName: null,
        taxCode: null,
        idNumberMasked: null,
        idFrontUrl: null,
        idBackUrl: null,
      })
    )
  )
  renderWithProviders(
    <NextIntlClientProvider
      locale="vi"
      messages={seller}
      timeZone="Asia/Ho_Chi_Minh"
    >
      <SellerAccount />
    </NextIntlClientProvider>
  )
  return sent
}

it("hiện ngày sinh, giới tính đã lưu và gửi null khi xóa", async () => {
  const sent = renderAccount()

  const birth = await screen.findByLabelText("Ngày sinh")
  await waitFor(() => expect(birth).toHaveValue("1990-05-20"))
  const gender = screen.getByLabelText("Giới tính")
  expect(gender).toHaveValue("Nam")
  expect(birth.closest("form")).toHaveAttribute("method", "post")

  fireEvent.change(birth, { target: { value: "" } })
  fireEvent.change(gender, { target: { value: "" } })
  fireEvent.click(screen.getAllByRole("button", { name: "Lưu thay đổi" })[0]!)

  await waitFor(() =>
    expect(sent).toEqual([
      { name: "Trần Văn Bán", birthDate: null, gender: null },
    ])
  )
})

it("báo lỗi ngày sinh ở tương lai và không gọi API", async () => {
  const sent = renderAccount()

  const birth = await screen.findByLabelText("Ngày sinh")
  await waitFor(() => expect(birth).toHaveValue("1990-05-20"))
  fireEvent.change(birth, { target: { value: "2999-01-01" } })
  fireEvent.click(screen.getAllByRole("button", { name: "Lưu thay đổi" })[0]!)

  expect(
    await screen.findByText(
      "Ngày sinh phải trước hôm nay và không trước năm 1900."
    )
  ).toBeInTheDocument()
  expect(sent).toEqual([])
})
