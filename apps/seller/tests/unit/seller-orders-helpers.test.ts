import { describe, expect, it } from "vitest"

import {
  formatDateTime,
  formatPlainDate,
  formatVnd,
  hasAction,
  hasOrderFilters,
  isPastDeadline,
  isVideoUrl,
  orderListParams,
  orderListQuery,
  orderStatuses,
  orderStatusTone,
  parseDate,
  parseOrderFilters,
  parseReturnFilters,
  refusalPayload,
  remainingEvidenceSlots,
  returnListParams,
  returnListQuery,
  returnStatuses,
  returnStatusTone,
  shipmentPayload,
  validateRefusal,
  validateRejectReason,
  validateTrackingCode,
} from "@/components/seller-orders/order-helpers"

describe("enum trạng thái", () => {
  it("đủ tab trạng thái đơn và hoàn hàng theo hợp đồng", () => {
    expect(orderStatuses).toEqual([
      "ChoXacNhan",
      "DangChuanBi",
      "DangGiao",
      "DaGiao",
      "DaNhan",
      "DaHuy",
      "DangHoanHang",
      "DaHoanTien",
    ])
    expect(returnStatuses).toHaveLength(7)
    expect(orderStatusTone("DaHuy")).toBe("red")
    expect(returnStatusTone("DangTranhChap")).toBe("red")
    expect(returnStatusTone("HoanTat")).toBe("green")
  })
})

describe("parseDate", () => {
  it("chỉ nhận ngày YYYY-MM-DD có thật", () => {
    expect(parseDate("2026-11-24")).toBe("2026-11-24")
    expect(parseDate("2026-02-30")).toBeUndefined()
    expect(parseDate("24/11/2026")).toBeUndefined()
    expect(parseDate(["2026-11-24"])).toBeUndefined()
    expect(parseDate(undefined)).toBeUndefined()
  })
})

describe("parseOrderFilters", () => {
  it("đọc bộ lọc hợp lệ và bỏ giá trị sai", () => {
    expect(
      parseOrderFilters({
        status: "DangGiao",
        q: "  DH26  ",
        from: "2026-11-01",
        to: "2026-11-24",
        payment: "COD",
        cursor: "abc_123",
      })
    ).toEqual({
      status: "DangGiao",
      search: "DH26",
      from: "2026-11-01",
      to: "2026-11-24",
      paymentMethod: "COD",
      cursor: "abc_123",
    })
    expect(
      parseOrderFilters({
        status: "Bogus",
        q: "   ",
        payment: "Card",
        cursor: "bad cursor!",
      })
    ).toEqual({
      status: undefined,
      search: undefined,
      from: undefined,
      to: undefined,
      paymentMethod: undefined,
      cursor: undefined,
    })
  })

  it("hoán đổi khoảng ngày đảo ngược và cắt từ khóa quá dài", () => {
    const filters = parseOrderFilters({
      from: "2026-11-24",
      to: "2026-11-01",
      q: "x".repeat(150),
    })
    expect(filters.from).toBe("2026-11-01")
    expect(filters.to).toBe("2026-11-24")
    expect(filters.search).toHaveLength(100)
  })
})

describe("tham số API và URL", () => {
  it("không đưa khóa trống vào params hay query", () => {
    expect(orderListParams({}, 10)).toEqual({ limit: 10 })
    expect(
      orderListParams(
        {
          status: "ChoXacNhan",
          search: "A",
          paymentMethod: "Vi",
          from: "2026-11-01",
        },
        10
      )
    ).toEqual({
      limit: 10,
      status: "ChoXacNhan",
      search: "A",
      paymentMethod: "Vi",
      from: "2026-11-01",
    })
    expect(orderListQuery("7", { paymentMethod: "QR", cursor: "c1" })).toEqual({
      store: "7",
      payment: "QR",
      cursor: "c1",
    })
    expect(orderListQuery("7", {})).toEqual({ store: "7" })
    expect(hasOrderFilters({ cursor: "c1" })).toBe(false)
    expect(hasOrderFilters({ to: "2026-11-01" })).toBe(true)
  })

  it("bộ lọc hoàn hàng giữ cửa hàng và trạng thái", () => {
    const filters = parseReturnFilters({ status: "ChoNguoiBan", q: "HH1" })
    expect(filters).toEqual({
      status: "ChoNguoiBan",
      search: "HH1",
      cursor: undefined,
    })
    expect(parseReturnFilters({ status: "ChoXacNhan" }).status).toBeUndefined()
    expect(returnListParams(filters, 10)).toEqual({
      limit: 10,
      status: "ChoNguoiBan",
      search: "HH1",
    })
    expect(returnListQuery("3", { ...filters, cursor: "n" })).toEqual({
      store: "3",
      status: "ChoNguoiBan",
      q: "HH1",
      cursor: "n",
    })
  })
})

describe("định dạng", () => {
  it("tiền VND giữ chính xác số lớn", () => {
    expect(formatVnd("4290000")).toBe("4.290.000₫")
    expect(formatVnd("900719925474099312")).toBe("900.719.925.474.099.312₫")
    expect(formatVnd("abc")).toBe("abc")
  })

  it("thời điểm theo giờ Việt Nam", () => {
    expect(formatDateTime("2026-11-24T03:42:00.000Z", "vi")).toBe(
      "10:42 24/11/2026"
    )
    expect(formatDateTime(null, "vi")).toBe("—")
    expect(formatDateTime("không phải ngày", "vi")).toBe("—")
    expect(formatPlainDate("2026-11-28")).toBe("28/11/2026")
    expect(formatPlainDate(null)).toBe("—")
  })

  it("nhận diện URL video", () => {
    expect(isVideoUrl("https://cdn.example/a.mp4?x=1")).toBe(true)
    expect(isVideoUrl("/uploads/a.jpg")).toBe(false)
  })
})

describe("hạn và thao tác", () => {
  it("so sánh hạn với thời điểm hiện tại", () => {
    const now = Date.parse("2026-11-29T00:00:00Z")
    expect(isPastDeadline("2026-11-28T00:00:00Z", now)).toBe(true)
    expect(isPastDeadline("2026-11-30T00:00:00Z", now)).toBe(false)
    expect(isPastDeadline(null, now)).toBe(false)
  })

  it("chỉ hiển thị thao tác có trong availableActions", () => {
    expect(hasAction(["confirm", "reject"], "reject")).toBe(true)
    expect(hasAction(["confirm"], "markShipped")).toBe(false)
    expect(hasAction(undefined, "confirm")).toBe(false)
  })
})

describe("form thao tác", () => {
  it("lý do từ chối đơn bắt buộc và tối đa 500 ký tự", () => {
    expect(validateRejectReason("   ")).toBe("required")
    expect(validateRejectReason("x".repeat(501))).toBe("tooLong")
    expect(validateRejectReason("Hết hàng")).toBeUndefined()
  })

  it("mã vận đơn tùy chọn theo regex hợp đồng", () => {
    expect(validateTrackingCode("")).toBeUndefined()
    expect(validateTrackingCode("GHN-123.45_A")).toBeUndefined()
    expect(validateTrackingCode("có dấu")).toBe("invalid")
    expect(validateTrackingCode("A".repeat(51))).toBe("tooLong")
    expect(shipmentPayload("  ")).toEqual({ status: "DangGiao" })
    expect(shipmentPayload(" GHN1 ")).toEqual({
      status: "DangGiao",
      trackingCode: "GHN1",
    })
  })

  it("bằng chứng shop: tổng hồ sơ ≤ 6 và mỗi lần ≤ 5", () => {
    expect(remainingEvidenceSlots(0)).toBe(5)
    expect(remainingEvidenceSlots(1)).toBe(5)
    expect(remainingEvidenceSlots(4)).toBe(2)
    expect(remainingEvidenceSlots(6)).toBe(0)
    expect(remainingEvidenceSlots(9)).toBe(0)
  })

  it("kiểm tra form từ chối hoàn hàng", () => {
    expect(validateRefusal("", [], 2)).toEqual({ reason: "required" })
    expect(validateRefusal("Sai mô tả", ["https://a.vn/1", "/b"], 2)).toEqual(
      {}
    )
    expect(validateRefusal("Lý do", ["a", "b", "c"], 2).evidence).toBe(
      "tooMany"
    )
    expect(validateRefusal("Lý do", ["http://a.vn/x"], 2).evidence).toBe(
      "invalid"
    )
    expect(validateRefusal("Lý do", ["//evil.vn/x"], 2).evidence).toBe(
      "invalid"
    )
    expect(validateRefusal("x".repeat(1001), [], 2).reason).toBe("tooLong")
    expect(refusalPayload(" Lý do ", [])).toEqual({ reason: "Lý do" })
    expect(refusalPayload("Lý do", ["/a"])).toEqual({
      reason: "Lý do",
      evidenceUrls: ["/a"],
    })
  })
})
