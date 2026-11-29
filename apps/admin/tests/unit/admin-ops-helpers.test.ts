import { describe, expect, it } from "vitest"

import {
  buildReason,
  canChangeAccountStatus,
  formatDate,
  formatDateTime,
  getApiErrorKind,
  getInitials,
  getPageRange,
  getStoreActions,
  getStoreBadge,
  maskEmail,
  maskPhone,
  normalizeSearch,
  parseAccountRole,
  parseAccountStatus,
  parseStoreTab,
} from "@/components/admin-ops/ops-helpers"

describe("getApiErrorKind", () => {
  it("phân loại lỗi theo mã HTTP", () => {
    expect(getApiErrorKind({ response: { status: 404 } })).toBe("notFound")
    expect(getApiErrorKind({ response: { status: 403 } })).toBe("forbidden")
    expect(getApiErrorKind({ response: { status: 409 } })).toBe("conflict")
    expect(getApiErrorKind({ response: { status: 400 } })).toBe("invalid")
    expect(getApiErrorKind({ response: { status: 500 } })).toBe("unknown")
    expect(getApiErrorKind(new Error("network"))).toBe("unknown")
    expect(getApiErrorKind(null)).toBe("unknown")
  })
})

describe("getStoreBadge", () => {
  it("ưu tiên trạng thái bị khóa", () => {
    expect(
      getStoreBadge({ status: "BiKhoa", verificationStatus: "ChoDuyet" })
    ).toBe("locked")
  })

  it("hiển thị trạng thái xác minh khi chưa xác minh xong", () => {
    expect(
      getStoreBadge({ status: "TamDong", verificationStatus: "ChoDuyet" })
    ).toBe("pending")
    expect(
      getStoreBadge({ status: "TamDong", verificationStatus: "TuChoi" })
    ).toBe("rejected")
    expect(
      getStoreBadge({ status: "TamDong", verificationStatus: "ChuaNop" })
    ).toBe("notSubmitted")
  })

  it("dùng trạng thái hoạt động khi đã xác minh", () => {
    expect(
      getStoreBadge({ status: "HoatDong", verificationStatus: "DaXacMinh" })
    ).toBe("active")
    expect(
      getStoreBadge({ status: "TamDong", verificationStatus: "DaXacMinh" })
    ).toBe("paused")
  })
})

describe("getStoreActions", () => {
  it("cho duyệt/từ chối hồ sơ chờ duyệt", () => {
    expect(
      getStoreActions({ status: "TamDong", verificationStatus: "ChoDuyet" })
    ).toEqual(["approve", "reject", "lock"])
  })

  it("chỉ mở khóa gian hàng bị khóa đã xác minh", () => {
    expect(
      getStoreActions({ status: "BiKhoa", verificationStatus: "DaXacMinh" })
    ).toEqual(["unlock"])
    expect(
      getStoreActions({ status: "BiKhoa", verificationStatus: "TuChoi" })
    ).toEqual([])
  })

  it("cho khóa gian hàng đang hoạt động", () => {
    expect(
      getStoreActions({ status: "HoatDong", verificationStatus: "DaXacMinh" })
    ).toEqual(["lock"])
  })
})

describe("parsers", () => {
  it("parseStoreTab trả về all khi không hợp lệ", () => {
    expect(parseStoreTab("pending")).toBe("pending")
    expect(parseStoreTab("x")).toBe("all")
    expect(parseStoreTab(["locked"])).toBe("all")
  })

  it("parseAccountRole mặc định là buyer", () => {
    expect(parseAccountRole("staff")).toBe("staff")
    expect(parseAccountRole(undefined)).toBe("buyer")
  })

  it("parseAccountStatus chỉ nhận enum hợp lệ", () => {
    expect(parseAccountStatus("BiKhoa")).toBe("BiKhoa")
    expect(parseAccountStatus("toString")).toBeUndefined()
    expect(parseAccountStatus(1)).toBeUndefined()
  })

  it("normalizeSearch cắt khoảng trắng và giới hạn độ dài", () => {
    expect(normalizeSearch("  gốm  ", 100)).toBe("gốm")
    expect(normalizeSearch("   ", 100)).toBeUndefined()
    expect(normalizeSearch("abcdef", 3)).toBe("abc")
    expect(normalizeSearch(["a"], 3)).toBeUndefined()
  })
})

describe("định dạng hiển thị", () => {
  it("che email và số điện thoại", () => {
    expect(maskEmail("minhanh@gmail.com")).toBe("m•••@gmail.com")
    expect(maskEmail("invalid")).toBe("invalid")
    expect(maskPhone("0901 234 123")).toBe("09•• ••• 123")
    expect(maskPhone("123")).toBe("123")
  })

  it("lấy chữ cái viết tắt", () => {
    expect(getInitials("Nguyễn Minh Anh")).toBe("NA")
    expect(getInitials("Gốm")).toBe("GỐ")
    expect(getInitials("  ")).toBe("")
  })

  it("ghép lý do từ chối", () => {
    expect(buildReason("Sai địa chỉ", " Bổ sung ảnh ")).toBe(
      "Sai địa chỉ. Bổ sung ảnh"
    )
    expect(buildReason("", "Ghi chú")).toBe("Ghi chú")
    expect(buildReason(" ", " ")).toBe("")
  })

  it("tính khoảng bản ghi trên trang", () => {
    expect(getPageRange(0, 10, 7)).toEqual({ from: 1, to: 7 })
    expect(getPageRange(2, 10, 10)).toEqual({ from: 21, to: 30 })
    expect(getPageRange(0, 10, 0)).toEqual({ from: 0, to: 0 })
  })

  it("định dạng ngày theo múi giờ Việt Nam", () => {
    expect(formatDate("2026-11-23T20:00:00Z", "vi-VN")).toBe("24/11/2026")
    expect(formatDate(null, "vi-VN")).toBe("—")
    expect(formatDate("not-a-date", "vi-VN")).toBe("—")
    expect(formatDateTime(undefined, "vi-VN")).toBe("—")
    expect(formatDateTime("2026-11-23T08:20:00Z", "vi-VN")).toContain("15:20")
  })

  it("chỉ cho đổi trạng thái người mua và người bán", () => {
    expect(canChangeAccountStatus("NguoiMua")).toBe(true)
    expect(canChangeAccountStatus("NguoiBan")).toBe(true)
    expect(canChangeAccountStatus("NhanVien")).toBe(false)
  })
})
