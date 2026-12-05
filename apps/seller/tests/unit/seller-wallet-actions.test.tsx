import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { expect, it, vi } from "vitest"

import {
  SellerWalletActions,
  type SellerWalletAction,
  type SellerWalletSummary,
} from "@/components/seller-growth/seller-wallet-actions"

import seller from "../../messages/vi/seller.json"
import sellerGrowth from "../../messages/vi/sellerGrowth.json"
import { server } from "../mocks/server"
import { fireEvent, renderWithProviders, screen } from "../test-utils"

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/wallet",
}))

const API = "http://localhost:3000/api/v1/seller/wallet"
const text = sellerGrowth.sellerGrowth.wallet

function renderActions(
  action: SellerWalletAction,
  summary: Partial<SellerWalletSummary> = {}
) {
  const onOpen = vi.fn()
  const onClose = vi.fn()
  renderWithProviders(
    <NextIntlClientProvider
      locale="vi"
      messages={{ ...seller, ...sellerGrowth }}
      timeZone="Asia/Ho_Chi_Minh"
    >
      <SellerWalletActions
        action={action}
        summary={{
          available: "250000",
          pinSet: true,
          lastPayout: null,
          ...summary,
        }}
        onClose={onClose}
        onOpen={onOpen}
      />
    </NextIntlClientProvider>
  )
  return { onOpen, onClose }
}

it("chưa đặt PIN thì mời đặt PIN trước khi rút", () => {
  const { onOpen } = renderActions("withdraw", { pinSet: false })
  expect(screen.getByText(text.withdraw.needPin)).toBeInTheDocument()
  fireEvent.click(screen.getByRole("button", { name: text.pin.setTitle }))
  expect(onOpen).toHaveBeenCalledWith("pin")
})

it("rút tiền: kiểm tra form, báo lỗi từ API rồi hiện kết quả giả lập", async () => {
  const bodies: unknown[] = []
  let fail = true
  server.use(
    http.post(`${API}/withdrawals`, async ({ request }) => {
      bodies.push(await request.json())
      if (fail) {
        fail = false
        return HttpResponse.json(
          {
            error: {
              code: "WALLET_PIN_LOCKED",
              message: "Nhập sai mã PIN quá 5 lần, ví tạm khóa 30 phút",
            },
          },
          { status: 409 }
        )
      }
      return HttpResponse.json(
        {
          transactionId: "1",
          code: "RUTSELL",
          amount: "250000",
          status: "ThanhCong",
          createdAt: "2026-12-04T03:00:00.000Z",
          completedAt: "2026-12-04T03:00:00.000Z",
          available: "0",
          payout: {
            bankName: "MB Bank",
            accountLast4: "8888",
            accountName: "TRAN THI B",
            transferNote: "ANHA RUTSELL",
            reference: "SIMSELL",
          },
        },
        { status: 201 }
      )
    })
  )
  renderActions("withdraw", {
    lastPayout: {
      bankName: "MB Bank",
      accountNumber: "0001118888",
      accountName: "TRAN THI B",
    },
  })
  const submit = () =>
    fireEvent.click(screen.getByRole("button", { name: text.withdraw.submit }))

  fireEvent.click(screen.getByRole("button", { name: text.withdraw.all }))
  expect(screen.getByLabelText(text.withdraw.amount)).toHaveValue("250.000")
  fireEvent.change(screen.getByLabelText(text.withdraw.accountNumber), {
    target: { value: "12" },
  })
  submit()
  expect(await screen.findByRole("alert")).toHaveTextContent(
    text.withdraw.accountNumberInvalid
  )
  fireEvent.change(screen.getByLabelText(text.withdraw.accountNumber), {
    target: { value: "0001118888" },
  })
  fireEvent.change(screen.getByLabelText(text.withdraw.accountName), {
    target: { value: "Tran 1" },
  })
  submit()
  expect(await screen.findByRole("alert")).toHaveTextContent(
    text.withdraw.accountNameInvalid
  )
  fireEvent.change(screen.getByLabelText(text.withdraw.accountName), {
    target: { value: "Tran Thi B" },
  })
  fireEvent.change(screen.getByLabelText(text.pin.label), {
    target: { value: "246810" },
  })
  submit()
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Nhập sai mã PIN quá 5 lần"
  )

  fireEvent.change(screen.getByLabelText(text.pin.label), {
    target: { value: "246810" },
  })
  submit()
  expect(await screen.findByText(/Đã rút 250\.000/)).toBeInTheDocument()
  expect(screen.getByText(/RUTSELL · SIMSELL/)).toBeInTheDocument()
  expect(bodies[1]).toEqual({
    amount: "250000",
    bankName: "MB Bank",
    accountNumber: "0001118888",
    accountName: "Tran Thi B",
    pin: "246810",
  })
})

it("đổi PIN cần mã hiện tại và gửi cả hai mã", async () => {
  const bodies: unknown[] = []
  server.use(
    http.put(`${API}/pin`, async ({ request }) => {
      bodies.push(await request.json())
      return new HttpResponse(null, { status: 204 })
    })
  )
  renderActions("pin")
  fireEvent.click(screen.getByRole("button", { name: text.pin.submit }))
  expect(await screen.findByRole("alert")).toHaveTextContent(text.pin.invalid)

  fireEvent.change(screen.getByLabelText(text.pin.current), {
    target: { value: "111111" },
  })
  fireEvent.change(screen.getByLabelText(text.pin.new), {
    target: { value: "222222" },
  })
  fireEvent.change(screen.getByLabelText(text.pin.confirm), {
    target: { value: "222222" },
  })
  fireEvent.click(screen.getByRole("button", { name: text.pin.submit }))
  expect(await screen.findByText(text.pin.saved)).toBeInTheDocument()
  expect(bodies).toEqual([{ pin: "222222", currentPin: "111111" }])
})

it("hộp thoại đổi PIN có liên kết quên PIN", () => {
  const { onOpen } = renderActions("pin")
  fireEvent.click(screen.getByRole("button", { name: text.forgot.link }))
  expect(onOpen).toHaveBeenCalledWith("forgotPin")
})

it("form quên PIN gửi mã và đặt PIN mới", async () => {
  const bodies: unknown[] = []
  let fail = true
  server.use(
    http.post(`${API}/pin/recovery`, () => {
      if (fail) {
        fail = false
        return HttpResponse.json(
          {
            error: {
              code: "RECOVERY_UNAVAILABLE",
              message: "Gửi mã qua email tạm thời không khả dụng",
            },
          },
          { status: 503 }
        )
      }
      return new HttpResponse(null, { status: 202 })
    }),
    http.post(`${API}/pin/reset`, async ({ request }) => {
      bodies.push(await request.json())
      return new HttpResponse(null, { status: 204 })
    })
  )
  renderActions("forgotPin")
  fireEvent.click(screen.getByRole("button", { name: text.forgot.send }))
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "tạm thời không khả dụng"
  )
  fireEvent.click(screen.getByRole("button", { name: text.forgot.send }))
  expect(await screen.findByText(text.forgot.sent)).toBeInTheDocument()

  fireEvent.change(screen.getByLabelText(text.forgot.code), {
    target: { value: "135790" },
  })
  fireEvent.change(screen.getByLabelText(text.pin.new), {
    target: { value: "112233" },
  })
  fireEvent.change(screen.getByLabelText(text.pin.confirm), {
    target: { value: "112234" },
  })
  fireEvent.click(screen.getByRole("button", { name: text.pin.submit }))
  expect(await screen.findByRole("alert")).toHaveTextContent(text.pin.mismatch)
  fireEvent.change(screen.getByLabelText(text.pin.confirm), {
    target: { value: "112233" },
  })
  fireEvent.click(screen.getByRole("button", { name: text.pin.submit }))
  expect(await screen.findByText(text.pin.saved)).toBeInTheDocument()
  expect(bodies).toEqual([{ code: "135790", pin: "112233" }])
})
