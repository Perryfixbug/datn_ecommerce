import {
  complaintCaseCode,
  complaintPositions,
  displayCode,
  normalizeCode,
  ORDERLESS_COMPLAINT_BASE,
  parseCaseCode,
  requireCode,
} from "../src/common/public-code.js"
import { displayCode as orderDisplayCode } from "../src/modules/shop-orders/order-values.js"

describe("mã nghiệp vụ công khai", () => {
  it("sinh mã chữ in hoa và số, không có dấu gạch, tối đa 20 ký tự", () => {
    const now = new Date("2026-12-01T00:00:00.000Z")
    for (const prefix of ["SP", "CH", "DH", "DS", "BC", "TC", "HH"]) {
      const code = displayCode(prefix, now)
      expect(code).toMatch(/^[A-Z0-9]{1,20}$/)
      expect(code.startsWith(prefix)).toBe(true)
    }
    expect(displayCode("SP")).toMatch(/^SP[A-Z0-9]+$/)
    // Import cũ qua order-values vẫn dùng cùng hàm.
    expect(orderDisplayCode).toBe(displayCode)
  })

  it("chuẩn hóa mã tra cứu và từ chối dữ liệu thiếu mã", () => {
    expect(normalizeCode("sp12ab")).toBe("SP12AB")
    expect(requireCode("SP1", "sản phẩm")).toBe("SP1")
    expect(() => requireCode(null, "sản phẩm")).toThrow()
    expect(() => requireCode("", "sản phẩm")).toThrow()
  })

  it("tách mã hồ sơ: hậu tố -n là khiếu nại, còn lại là báo cáo/tranh chấp", () => {
    expect(parseCaseCode("bc12")).toEqual({ kind: "record", code: "BC12" })
    expect(parseCaseCode("ds9x-3")).toEqual({
      kind: "complaint",
      base: "DS9X",
      position: 3,
    })
    expect(parseCaseCode("KN-1")).toEqual({
      kind: "complaint",
      base: ORDERLESS_COMPLAINT_BASE,
      position: 1,
    })
    for (const value of [
      "",
      "DS1-0",
      "DS1-01",
      "DS1-10000",
      "DS1-2-3",
      "DS_1",
      "A".repeat(21),
    ])
      expect(parseCaseCode(value)).toBeNull()
  })

  it("đánh số khiếu nại theo người gửi và đơn, thời điểm gửi rồi ID", () => {
    const at = (day: number) => new Date(Date.UTC(2026, 10, day))
    const row = (
      idKhieuNai: bigint,
      idNguoiGui: bigint,
      idDonHang: bigint | null,
      idCuaHang: bigint | null,
      day: number
    ) => ({
      idKhieuNai,
      idNguoiGui,
      idDonHang,
      idCuaHang,
      thoiGianGui: at(day),
    })
    const positions = complaintPositions([
      row(5n, 2n, 500n, 10n, 3),
      row(3n, 2n, 500n, 10n, 1),
      // Cùng thời điểm: ID nhỏ hơn đứng trước.
      row(9n, 2n, 500n, 10n, 2),
      row(8n, 2n, 500n, 10n, 2),
      // Đơn chính (không gắn đơn shop) là nhóm riêng.
      row(4n, 2n, 500n, null, 5),
      // Người mua khác cùng đơn không ảnh hưởng thứ tự.
      row(1n, 3n, 500n, 10n, 0),
      row(7n, 2n, null, null, 4),
    ])
    expect(Object.fromEntries(positions)).toEqual({
      "3": 1,
      "8": 2,
      "9": 3,
      "5": 4,
      "4": 1,
      "1": 1,
      "7": 1,
    })
    expect(complaintCaseCode("DS500", 2)).toBe("DS500-2")
    expect(complaintCaseCode(null, 1)).toBe("KN-1")
  })
})
