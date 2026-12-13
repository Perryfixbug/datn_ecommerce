import {
  RESET_CONFIRM_VALUE,
  decideReset,
  nonZero,
  parseResetEnv,
} from "../scripts/amazon-reset-plan.js"

const clean = {
  deletions: { SanPham: 1000, DanhGia: 9000 },
  native: { "ChiTietGioHang thật": 0, "BaoCao thật": 0 },
  blocking: { "ChiTietDonHang thật": 0 },
}

describe("Amazon reset plan", () => {
  it("dry-runs by default and deletes only with the exact confirmation", () => {
    expect(parseResetEnv({})).toEqual({
      confirmed: false,
      allowNativeRefs: false,
    })
    expect(
      parseResetEnv({
        AMAZON_RESET_CONFIRM: ` ${RESET_CONFIRM_VALUE} `,
        AMAZON_RESET_ALLOW_NATIVE_REFS: "true",
      })
    ).toEqual({ confirmed: true, allowNativeRefs: true })
    expect(() => parseResetEnv({ AMAZON_RESET_CONFIRM: "yes" })).toThrow(
      /delete-amazon-data/
    )
    expect(() =>
      parseResetEnv({ AMAZON_RESET_ALLOW_NATIVE_REFS: "1" })
    ).toThrow(/true hoặc false/)
  })

  it("allows a dry run or deletion when no native data is referenced", () => {
    expect(
      decideReset(clean, { confirmed: false, allowNativeRefs: false })
    ).toEqual({ action: "dry-run", reasons: [] })
    expect(
      decideReset(clean, { confirmed: true, allowNativeRefs: false })
    ).toEqual({ action: "delete", reasons: [] })
  })

  it("refuses native references unless explicitly allowed", () => {
    const plan = { ...clean, native: { ...clean.native, "BaoCao thật": 2 } }
    const refused = decideReset(plan, {
      confirmed: true,
      allowNativeRefs: false,
    })
    expect(refused.action).toBe("refuse")
    expect(refused.reasons).toEqual([expect.stringContaining("BaoCao thật: 2")])
    expect(
      decideReset(plan, { confirmed: true, allowNativeRefs: true }).action
    ).toBe("delete")
    // Chạy thử cũng báo từ chối để người chạy thấy trước.
    expect(
      decideReset(plan, { confirmed: false, allowNativeRefs: false }).action
    ).toBe("refuse")
  })

  it("always refuses blocking native data such as real orders", () => {
    const plan = {
      ...clean,
      blocking: { "ChiTietDonHang thật": 1 },
    }
    const decision = decideReset(plan, {
      confirmed: true,
      allowNativeRefs: true,
    })
    expect(decision.action).toBe("refuse")
    expect(decision.reasons).toEqual([
      expect.stringContaining("ChiTietDonHang thật: 1"),
    ])
  })

  it("lists only non-zero counts in declaration order", () => {
    expect(nonZero({ A: 0, B: 2, C: 1 })).toEqual([
      ["B", 2],
      ["C", 1],
    ])
  })
})
