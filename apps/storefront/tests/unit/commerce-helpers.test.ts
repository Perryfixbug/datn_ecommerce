import { describe, expect, it } from "vitest"

import {
  ORDER_STATUSES,
  RETURN_STATUSES,
  errorStatus,
  failureText,
  formatDate,
  formatDateTime,
  formatMoney,
  notificationDay,
  orderProgress,
  readFailure,
  returnTone,
  safeImageUrl,
  statusTone,
  storeInitials,
} from "@/components/commerce/commerce-helpers"

describe("định dạng", () => {
  it("định dạng tiền, chữ viết tắt và ảnh an toàn", () => {
    expect(formatMoney("4990000").replace(/\s/g, " ")).toMatch(/4\.990\.000/)
    expect(formatMoney(10n)).toMatch(/10/)
    expect(storeInitials("Nhà Gỗ")).toBe("NG")
    expect(storeInitials("Anha")).toBe("AN")
    expect(storeInitials("  ")).toBe("")
    expect(safeImageUrl("https://x.y/z.png")).toBe("https://x.y/z.png")
    expect(safeImageUrl("javascript:alert(1)")).toBeNull()
    expect(safeImageUrl("/anha-p-ban-an-tron.jpg")).toBe(
      "/anha-p-ban-an-tron.jpg"
    )
    expect(safeImageUrl("//evil.example/a.png")).toBeNull()
    expect(safeImageUrl(undefined)).toBeNull()
  })
})

describe("đơn hàng", () => {
  it("đặt trạng thái lên thanh tiến trình", () => {
    expect(orderProgress("ChoXacNhan")).toEqual({
      active: 0,
      cancelled: false,
    })
    expect(orderProgress("DaGiao")).toEqual({ active: 3, cancelled: false })
    expect(orderProgress("DaHuy")).toEqual({ active: 0, cancelled: true })
    expect(orderProgress("DangHoanHang")).toBeNull()
  })

  it("ánh xạ tông màu và đường dẫn", () => {
    expect(statusTone("DaHuy")).toBe("danger")
    expect(statusTone("DaHoanTien")).toBe("neutral")
    expect(statusTone("DangGiao")).toBe("success")
  })
})

describe("thông báo và lỗi", () => {
  const now = new Date("2026-11-29T05:00:00Z") // 12:00 tại Việt Nam

  it("nhận biết hôm nay, hôm qua theo giờ Việt Nam", () => {
    expect(notificationDay("2026-11-29T02:20:00Z", now)).toEqual({
      kind: "today",
      time: "09:20",
    })
    expect(notificationDay("2026-11-28T09:10:00Z", now).kind).toBe("yesterday")
    // 23:30 ngày 27 theo UTC đã là ngày 28 tại Việt Nam.
    expect(notificationDay("2026-11-27T18:00:00Z", now).kind).toBe("yesterday")
    expect(notificationDay("2026-11-21T07:30:00Z", now).kind).toBe("other")
  })

  it("đọc mã HTTP từ lỗi axios", () => {
    expect(errorStatus({ response: { status: 404 } })).toBe(404)
    expect(errorStatus(new Error("x"))).toBeUndefined()
    expect(errorStatus(null)).toBeUndefined()
  })
})

describe("lỗi API và thời gian", () => {
  const fail = (status: number, data?: unknown) => ({
    response: { status, data },
  })
  const text = (key: string) => `[${key}]`

  it("phân biệt route chưa mở với 404 nghiệp vụ", () => {
    expect(readFailure(fail(404)).kind).toBe("notOpen")
    expect(
      readFailure(
        fail(404, { error: { code: "INTERNAL_ERROR", message: "Lỗi máy chủ" } })
      )
    ).toMatchObject({ kind: "notOpen", message: undefined })
    expect(
      readFailure(
        fail(404, { error: { code: "ORDER_NOT_FOUND", message: "Không thấy" } })
      )
    ).toMatchObject({ kind: "invalid", code: "ORDER_NOT_FOUND" })
  })

  it("phân loại mã HTTP và đọc envelope lỗi", () => {
    expect(readFailure(fail(401)).kind).toBe("unauthorized")
    expect(readFailure(fail(403)).kind).toBe("forbidden")
    expect(readFailure(fail(500)).kind).toBe("server")
    expect(readFailure(new Error("offline")).kind).toBe("network")
    expect(
      readFailure(
        fail(409, { error: { code: "CHECKOUT_EXPIRED", message: "Hết hạn" } })
      )
    ).toMatchObject({
      kind: "conflict",
      code: "CHECKOUT_EXPIRED",
      message: "Hết hạn",
    })
    expect(readFailure(fail(400, { error: { message: "  " } })).message).toBe(
      undefined
    )
  })

  it("chọn câu báo lỗi hiển thị", () => {
    expect(failureText(readFailure(fail(404)), text)).toBe("[apiUnavailable]")
    expect(failureText(readFailure(fail(401)), text)).toBe("[unauthorized]")
    expect(failureText(readFailure(fail(403)), text)).toBe("[forbidden]")
    expect(failureText(readFailure(fail(502)), text)).toBe("[failed]")
    expect(failureText(readFailure(fail(400)), text)).toBe("[failed]")
    expect(
      failureText(
        readFailure(fail(409, { error: { code: "X", message: "Hết hàng" } })),
        text
      )
    ).toBe("Hết hàng")
    // GHN chưa tính được phí: hiện lý do từ backend thay cho câu lỗi chung.
    const shipping = (message?: string) =>
      failureText(
        readFailure(
          fail(503, { error: { code: "SHIPPING_UNAVAILABLE", message } })
        ),
        text
      )
    expect(shipping("Chưa tính được phí vận chuyển")).toBe(
      "Chưa tính được phí vận chuyển"
    )
    expect(shipping()).toBe("[failed]")
  })

  it("định dạng thời điểm và ngày theo giờ Việt Nam", () => {
    expect(formatDateTime("2026-11-24T03:00:00Z")).toBe("24/11/2026 · 10:00")
    expect(formatDateTime("2026-11-24T17:30:00Z")).toBe("25/11/2026 · 00:30")
    expect(formatDateTime(null)).toBe("")
    expect(formatDateTime("sai")).toBe("sai")
    expect(formatDate("2026-11-27")).toBe("27/11/2026")
    expect(formatDate(undefined)).toBe("")
  })

  it("liệt kê đủ trạng thái đơn và hoàn hàng", () => {
    expect(ORDER_STATUSES).toHaveLength(8)
    expect(RETURN_STATUSES).toHaveLength(7)
    expect(returnTone("DangTranhChap")).toBe("danger")
    expect(returnTone("HoanTat")).toBe("neutral")
    expect(returnTone("ChoGuiTra")).toBe("success")
  })
})
