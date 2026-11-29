import { describe, expect, it } from "vitest"

import {
  WALLET_TYPE_FILTERS,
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
    expect(WALLET_TYPE_FILTERS).toEqual(["ThanhToan", "HoanTien"])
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
})
