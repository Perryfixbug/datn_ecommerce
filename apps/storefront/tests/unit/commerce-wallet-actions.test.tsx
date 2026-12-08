import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { expect, it, vi } from "vitest"

import { BuyerWallet } from "@/components/commerce/buyer-wallet"
import { WalletTopUpReturn } from "@/components/commerce/wallet-top-up-return"

import commerce from "../../messages/vi/commerce.json"
import { server } from "../mocks/server"
import { fireEvent, renderWithProviders, screen, waitFor } from "../test-utils"

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}))

const API = "http://localhost:3000/api/v1"
const text = commerce.commerce.wallet

type Summary = {
  available: string
  status: "HoatDong" | "BiKhoa"
  pinSet: boolean
  pinLockedUntil: string | null
  lastPayout: {
    bankName: string
    accountNumber: string
    accountName: string
  } | null
}

function mockWallet(
  summary: Partial<Summary> = {},
  paymentUrl = "https://evil.example/pay"
) {
  let current: Summary = {
    available: "500000",
    status: "HoatDong",
    pinSet: false,
    pinLockedUntil: null,
    lastPayout: null,
    ...summary,
  }
  const requests: { path: string; body: unknown }[] = []
  server.use(
    http.get(`${API}/wallet`, () => HttpResponse.json(current)),
    http.get(`${API}/wallet/transactions`, () =>
      HttpResponse.json({
        nextCursor: null,
        total: 1,
        items: [
          {
            transactionId: "9",
            code: "RUTABC",
            type: "Rut",
            amount: "-100000",
            status: "ThanhCong",
            createdAt: "2026-12-04T03:00:00.000Z",
            completedAt: "2026-12-04T03:00:00.000Z",
            orderId: null,
            orderCode: null,
            storeId: null,
            storeName: null,
            storeOrderCode: null,
            note: null,
            payout: {
              bankName: "ACB",
              accountLast4: "4321",
              accountName: "MINH ANH",
              transferNote: "ANHA RUTABC",
              reference: "SIM1",
            },
          },
        ],
      })
    ),
    http.put(`${API}/wallet/pin`, async ({ request }) => {
      requests.push({ path: "pin", body: await request.json() })
      current = { ...current, pinSet: true }
      return new HttpResponse(null, { status: 204 })
    }),
    http.post(`${API}/wallet/withdrawals`, async ({ request }) => {
      const body = (await request.json()) as { pin: string }
      requests.push({ path: "withdrawals", body })
      if (body.pin === "000000")
        return HttpResponse.json(
          {
            error: {
              code: "WALLET_PIN_INVALID",
              message: "Mã PIN không đúng, còn 4 lần thử",
            },
          },
          { status: 400 }
        )
      return HttpResponse.json(
        {
          transactionId: "10",
          code: "RUTNEW",
          amount: "200000",
          status: "ThanhCong",
          createdAt: "2026-12-04T03:00:00.000Z",
          completedAt: "2026-12-04T03:00:00.000Z",
          available: "300000",
          payout: {
            bankName: "ACB",
            accountLast4: "4321",
            accountName: "MINH ANH",
            transferNote: "ANHA RUTNEW",
            reference: "SIMXYZ",
          },
        },
        { status: 201 }
      )
    }),
    http.post(`${API}/wallet/top-ups`, async ({ request }) => {
      requests.push({ path: "top-ups", body: await request.json() })
      return HttpResponse.json(
        {
          transactionId: "11",
          code: "NAPNEW",
          amount: "200000",
          paymentUrl,
          expiresAt: "2026-12-04T03:15:00.000Z",
        },
        { status: 201 }
      )
    })
  )
  return requests
}

function renderWallet() {
  return renderWithProviders(
    <NextIntlClientProvider
      locale="vi"
      messages={commerce}
      timeZone="Asia/Ho_Chi_Minh"
    >
      <BuyerWallet />
    </NextIntlClientProvider>
  )
}

it("chưa có PIN: rút tiền yêu cầu đặt PIN trước, đặt PIN gửi mã mới", async () => {
  const requests = mockWallet()
  renderWallet()
  expect(await screen.findByText(/Về ACB •••• 4321/)).toBeInTheDocument()

  fireEvent.click(await screen.findByRole("button", { name: /Rút tiền/ }))
  expect(await screen.findByText(text.withdraw.needPin)).toBeInTheDocument()
  fireEvent.click(screen.getByRole("button", { name: text.pin.setTitle }))

  const pin = await screen.findByLabelText(text.pin.new)
  const confirm = screen.getByLabelText(text.pin.confirm)
  fireEvent.change(pin, { target: { value: "12a3456" } })
  expect(pin).toHaveValue("123456")
  fireEvent.change(confirm, { target: { value: "654321" } })
  fireEvent.click(screen.getByRole("button", { name: text.pin.submit }))
  expect(await screen.findByRole("alert")).toHaveTextContent(text.pin.mismatch)

  fireEvent.change(confirm, { target: { value: "123456" } })
  fireEvent.click(screen.getByRole("button", { name: text.pin.submit }))
  expect(await screen.findByText(text.pin.saved)).toBeInTheDocument()
  expect(requests).toEqual([{ path: "pin", body: { pin: "123456" } }])
})

it("rút tiền: điền sẵn tài khoản lần trước, báo lỗi PIN rồi rút thành công", async () => {
  const requests = mockWallet({
    pinSet: true,
    lastPayout: {
      bankName: "ACB",
      accountNumber: "987654321",
      accountName: "MINH ANH",
    },
  })
  renderWallet()
  fireEvent.click(await screen.findByRole("button", { name: /Rút tiền/ }))

  const amount = await screen.findByLabelText(text.withdraw.amount)
  fireEvent.change(amount, { target: { value: "5.000" } })
  fireEvent.click(screen.getByRole("button", { name: text.withdraw.submit }))
  expect(await screen.findByRole("alert")).toHaveTextContent(text.withdraw.min)

  fireEvent.change(amount, { target: { value: "900.000" } })
  fireEvent.click(screen.getByRole("button", { name: text.withdraw.submit }))
  expect(await screen.findByRole("alert")).toHaveTextContent(
    text.withdraw.insufficient
  )

  fireEvent.change(amount, { target: { value: "200.000" } })
  expect(amount).toHaveValue("200.000")
  expect(screen.getByLabelText(text.withdraw.accountNumber)).toHaveValue(
    "987654321"
  )
  const pin = screen.getByLabelText(text.pin.label)
  fireEvent.click(screen.getByRole("button", { name: text.withdraw.submit }))
  expect(await screen.findByRole("alert")).toHaveTextContent(text.pin.invalid)

  fireEvent.change(pin, { target: { value: "000000" } })
  fireEvent.click(screen.getByRole("button", { name: text.withdraw.submit }))
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Mã PIN không đúng, còn 4 lần thử"
  )
  expect(pin).toHaveValue("")

  fireEvent.change(pin, { target: { value: "123456" } })
  fireEvent.click(screen.getByRole("button", { name: text.withdraw.submit }))
  expect(await screen.findByText(/Đã rút 200\.000/)).toBeInTheDocument()
  expect(screen.getByText(/SIMXYZ/)).toBeInTheDocument()
  expect(requests.at(-1)).toEqual({
    path: "withdrawals",
    body: {
      amount: "200000",
      bankName: "ACB",
      accountNumber: "987654321",
      accountName: "MINH ANH",
      pin: "123456",
    },
  })
})

it("nạp tiền: kiểm tra khoảng số tiền và chặn link thanh toán lạ", async () => {
  const requests = mockWallet()
  renderWallet()
  fireEvent.click(await screen.findByRole("button", { name: /Nạp tiền/ }))

  const amount = await screen.findByLabelText(text.topUp.amount)
  fireEvent.change(amount, { target: { value: "1000" } })
  fireEvent.click(screen.getByRole("button", { name: text.topUp.submit }))
  expect(await screen.findByRole("alert")).toHaveTextContent(text.topUp.range)

  fireEvent.click(screen.getByRole("button", { name: /200\.000/ }))
  fireEvent.click(screen.getByRole("button", { name: text.topUp.submit }))
  expect(await screen.findByRole("alert")).toHaveTextContent(
    text.topUp.untrusted
  )
  await waitFor(() =>
    expect(requests).toEqual([{ path: "top-ups", body: { amount: "200000" } }])
  )
})

it("nạp tiền: đang chuyển sang VNPay thì hiện link mở thủ công và không tạo trùng", async () => {
  const url =
    "https://sandbox.vnpaytest.vn/paymentv2/vpcpay.html?vnp_TxnRef=NAPNEW"
  const requests = mockWallet({}, url)
  renderWallet()
  fireEvent.click(await screen.findByRole("button", { name: /Nạp tiền/ }))
  fireEvent.click(await screen.findByRole("button", { name: /200\.000/ }))
  fireEvent.click(screen.getByRole("button", { name: text.topUp.submit }))
  const open = await screen.findByRole("link", { name: /Mở trang VNPay/ })
  expect(open).toHaveAttribute("href", url)
  expect(screen.getByText(/tắt VPN\/proxy/)).toBeInTheDocument()
  const busy = screen.getByRole("button", { name: text.topUp.redirecting })
  expect(busy).toBeDisabled()
  fireEvent.submit(busy.closest("form")!)
  await waitFor(() => expect(requests).toHaveLength(1))
})

it("ví bị khóa thì tắt nạp/rút và hiện thời điểm hết khóa PIN", async () => {
  mockWallet({
    status: "BiKhoa",
    pinSet: true,
    pinLockedUntil: "2026-12-04T04:00:00.000Z",
  })
  renderWallet()
  expect(await screen.findByRole("button", { name: /Nạp tiền/ })).toBeDisabled()
  expect(screen.getByRole("button", { name: /Rút tiền/ })).toBeDisabled()
  expect(screen.getByRole("button", { name: /Đổi mã PIN/ })).toBeEnabled()
  expect(screen.getByText(/bị khóa đến/)).toBeInTheDocument()
})

it("trang kết quả nạp tiền hiện trạng thái và số dư từ backend", async () => {
  const seen: string[] = []
  server.use(
    http.get(`${API}/wallet/top-ups/vnpay-return`, ({ request }) => {
      seen.push(new URL(request.url).searchParams.get("vnp_TxnRef") ?? "")
      return HttpResponse.json({
        transactionId: "11",
        code: "NAPNEW",
        amount: "200000",
        status: "ThanhCong",
        available: "700000",
        responseCode: "00",
      })
    })
  )
  renderWithProviders(
    <NextIntlClientProvider
      locale="vi"
      messages={commerce}
      timeZone="Asia/Ho_Chi_Minh"
    >
      <WalletTopUpReturn
        params={{ vnp_TxnRef: "NAPNEW", vnp_SecureHash: "x" }}
      />
    </NextIntlClientProvider>
  )
  expect(
    await screen.findByText(text.topUpReturn.status.ThanhCong)
  ).toBeInTheDocument()
  expect(screen.getByText(/Số dư hiện tại: 700\.000/)).toBeInTheDocument()
  expect(
    screen.getByRole("link", { name: text.topUpReturn.backWallet })
  ).toHaveAttribute("href", "/wallet")
  expect(seen).toEqual(["NAPNEW"])
})

it("quên PIN: gửi mã qua email rồi đặt PIN mới bằng mã", async () => {
  mockWallet({ pinSet: true })
  const bodies: unknown[] = []
  let sends = 0
  server.use(
    http.post(`${API}/wallet/pin/recovery`, () => {
      sends += 1
      if (sends === 2)
        return HttpResponse.json(
          {
            error: {
              code: "TOO_MANY_REQUESTS",
              message: "Vui lòng đợi 1 phút trước khi gửi lại mã",
            },
          },
          { status: 429 }
        )
      return new HttpResponse(null, { status: 202 })
    }),
    http.post(`${API}/wallet/pin/reset`, async ({ request }) => {
      const body = (await request.json()) as { code: string }
      bodies.push(body)
      if (body.code === "000000")
        return HttpResponse.json(
          {
            error: {
              code: "INVALID_RECOVERY_CODE",
              message: "Mã xác nhận không đúng hoặc đã hết hạn",
            },
          },
          { status: 400 }
        )
      return new HttpResponse(null, { status: 204 })
    })
  )
  renderWallet()
  fireEvent.click(await screen.findByRole("button", { name: /Đổi mã PIN/ }))
  fireEvent.click(await screen.findByRole("button", { name: text.forgot.link }))
  fireEvent.click(await screen.findByRole("button", { name: text.forgot.send }))
  expect(await screen.findByText(text.forgot.sent)).toBeInTheDocument()

  fireEvent.click(screen.getByRole("button", { name: text.forgot.resend }))
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Vui lòng đợi 1 phút"
  )

  const code = screen.getByLabelText(text.forgot.code)
  fireEvent.click(screen.getByRole("button", { name: text.pin.submit }))
  expect(await screen.findByRole("alert")).toHaveTextContent(
    text.forgot.codeInvalid
  )
  fireEvent.change(code, { target: { value: "000000" } })
  fireEvent.change(screen.getByLabelText(text.pin.new), {
    target: { value: "246810" },
  })
  fireEvent.change(screen.getByLabelText(text.pin.confirm), {
    target: { value: "246810" },
  })
  fireEvent.click(screen.getByRole("button", { name: text.pin.submit }))
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Mã xác nhận không đúng"
  )
  fireEvent.change(code, { target: { value: "482913" } })
  fireEvent.click(screen.getByRole("button", { name: text.pin.submit }))
  expect(await screen.findByText(text.pin.saved)).toBeInTheDocument()
  expect(bodies.at(-1)).toEqual({ code: "482913", pin: "246810" })
})
