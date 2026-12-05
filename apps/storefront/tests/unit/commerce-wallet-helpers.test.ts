import { describe, expect, it } from "vitest"

import {
  amountDisplay,
  amountValue,
  digitsOnly,
  validAccountName,
  validAccountNumber,
  validPin,
} from "@shared/ui/lib/wallet-banks"

import {
  WALLET_TYPE_FILTERS,
  isTopUpReturn,
  signedMoney,
  walletParams,
} from "@/components/commerce/wallet-helpers"

describe("Ví Anhà", () => {
  it("chuyển bộ lọc sang query, bỏ ngày sai và đổi chỗ khoảng ngược", () => {
    expect(walletParams({ type: "", from: "", to: "" })).toEqual({ limit: 20 })
    expect(
      walletParams({ type: "HoanTien", from: "2026-11-30", to: "2026-11-01" })
    ).toEqual({
      limit: 20,
      type: "HoanTien",
      from: "2026-11-01",
      to: "2026-11-30",
    })
    expect(
      walletParams({ type: "", from: "30/11/2026", to: "2026-11-30" }, 50)
    ).toEqual({ limit: 50, to: "2026-11-30" })
    expect(WALLET_TYPE_FILTERS).toEqual(["Nap", "Rut", "ThanhToan", "HoanTien"])
  })

  it("định dạng số tiền có dấu theo ghi có/ghi nợ", () => {
    const credit = signedMoney("150000")
    expect(credit.tone).toBe("credit")
    expect(credit.text.startsWith("+")).toBe(true)
    expect(credit.text).toMatch(/150\.000/)
    const debit = signedMoney("-5110000")
    expect(debit.tone).toBe("debit")
    expect(debit.text.startsWith("−")).toBe(true)
    expect(debit.text).toMatch(/5\.110\.000/)
    expect(signedMoney("0").tone).toBe("neutral")
  })

  it("nhận diện Return URL của phiên nạp ví theo tiền tố NAP", () => {
    expect(isTopUpReturn({ vnp_TxnRef: "NAPMB12XYZ" })).toBe(true)
    expect(isTopUpReturn({ vnp_TxnRef: "123456" })).toBe(false)
    expect(isTopUpReturn({})).toBe(false)
  })

  it("chuẩn hóa ô nhập số tiền và kiểm tra form rút tiền", () => {
    expect(digitsOnly("12.3a4 5")).toBe("12345")
    expect(amountValue("00.150.000đ")).toBe("150000")
    expect(amountValue("")).toBe("")
    expect(amountDisplay("1500000")).toBe("1.500.000")
    expect(amountDisplay("abc")).toBe("")
    expect(validAccountNumber("012345")).toBe(true)
    expect(validAccountNumber("12345")).toBe(false)
    expect(validAccountName("  Nguyễn Văn A ")).toBe(true)
    expect(validAccountName("A1")).toBe(false)
    expect(validPin("123456")).toBe(true)
    expect(validPin("12345a")).toBe(false)
  })
})
