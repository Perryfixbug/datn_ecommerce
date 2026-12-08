import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import { expect, it, vi } from "vitest"

import { ProfileEditSection } from "@/components/account/profile-edit-form"

import account from "../../messages/vi/account.json"
import { server } from "../mocks/server"
import { fireEvent, renderWithProviders, screen, waitFor } from "../test-utils"

const { push } = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ push }) }))

const API = "http://localhost:3000/api/v1"

const profile = {
  id: "2",
  name: "Nguyễn Minh Anh",
  email: "minhanh@example.com",
  phone: "0900000123",
  birthDate: null,
  gender: null,
  avatarUrl: null,
}

function renderForm() {
  const sent: unknown[] = []
  server.use(
    http.get(`${API}/me`, () => HttpResponse.json(profile)),
    http.patch(`${API}/me`, async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>
      sent.push(body)
      return HttpResponse.json({ ...profile, ...body })
    })
  )
  renderWithProviders(
    <NextIntlClientProvider
      locale="vi"
      messages={account}
      timeZone="Asia/Ho_Chi_Minh"
    >
      <ProfileEditSection />
    </NextIntlClientProvider>
  )
  return sent
}

it("lưu ngày sinh và giới tính cùng họ tên", async () => {
  const sent = renderForm()

  const birth = await screen.findByLabelText("Ngày sinh")
  expect(birth).toHaveAttribute("type", "date")
  expect(birth).toHaveAttribute("min", "1900-01-01")
  expect(birth.closest("form")).toHaveAttribute("method", "post")
  fireEvent.change(birth, { target: { value: "2002-08-15" } })
  fireEvent.change(screen.getByLabelText("Giới tính"), {
    target: { value: "Nu" },
  })
  fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }))

  await waitFor(() =>
    expect(sent).toEqual([
      { name: "Nguyễn Minh Anh", birthDate: "2002-08-15", gender: "Nu" },
    ])
  )
  expect(push).toHaveBeenCalledWith("/account/profile")
})

it("chặn ngày sinh không trước hôm nay và không gọi API", async () => {
  const sent = renderForm()

  fireEvent.change(await screen.findByLabelText("Ngày sinh"), {
    target: { value: "2999-01-01" },
  })
  fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }))

  expect(
    await screen.findByText(
      "Ngày sinh phải trước hôm nay và không trước năm 1900."
    )
  ).toBeInTheDocument()
  expect(sent).toEqual([])
})
