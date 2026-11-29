import { describe, expect, it } from "vitest"

import {
  barPercent,
  buildPeriodParams,
  caseHref,
  caseKindOf,
  caseSubject,
  caseTabParams,
  classifyError,
  currentCursor,
  cursorReducer,
  formatPercent,
  formatVnd,
  getErrorStatus,
  getFieldErrors,
  groupEvidenceBySide,
  growthDelta,
  initialCursorState,
  isCaseQueryKey,
  isKnownAction,
  parseCaseTab,
  ratio,
  reportIdOf,
  safeDecode,
  safeEvidenceUrl,
  splitEvidence,
} from "@/components/admin-monitor/monitor-utils"

const httpError = (status: number, data?: unknown) => ({
  response: { status, data },
})

describe("lỗi API", () => {
  it("đọc mã HTTP và phân loại", () => {
    expect(getErrorStatus(httpError(404))).toBe(404)
    expect(getErrorStatus(new Error("x"))).toBeUndefined()
    expect(getErrorStatus(null)).toBeUndefined()
    expect(classifyError(httpError(404))).toBe("notOpen")
    expect(classifyError(httpError(403))).toBe("forbidden")
    expect(classifyError(httpError(409))).toBe("conflict")
    expect(classifyError(httpError(500))).toBe("generic")
  })

  it("lấy lỗi theo trường đầu tiên", () => {
    const error = httpError(400, {
      error: {
        details: [
          { field: "reason", message: "Bắt buộc" },
          { field: "reason", message: "Trùng" },
          { code: "x", message: "không có field" },
        ],
      },
    })
    expect(getFieldErrors(error)).toEqual({ reason: "Bắt buộc" })
    expect(getFieldErrors(undefined)).toEqual({})
  })
})

describe("mã hồ sơ", () => {
  it("giải mã an toàn và tạo đường dẫn", () => {
    expect(safeDecode("report%3A1")).toBe("report:1")
    expect(safeDecode("%E0%A4%A")).toBe("%E0%A4%A")
    expect(caseHref("dispute:1:2")).toBe("/cases/dispute%3A1%3A2")
  })

  it("nhận loại và ID báo cáo", () => {
    expect(caseKindOf("complaint:5")).toBe("complaint")
    expect(caseKindOf("other:5")).toBeUndefined()
    expect(reportIdOf("report:900000000501")).toBe("900000000501")
    expect(reportIdOf("42")).toBe("42")
  })

  it("nhận query key cần làm mới", () => {
    expect(isCaseQueryKey(["/api/v1/admin/cases", { limit: 1 }])).toBe(true)
    expect(isCaseQueryKey(["/api/v1/admin/cases/report%3A1"])).toBe(true)
    expect(isCaseQueryKey(["/api/v1/admin/case-history", {}])).toBe(true)
    expect(isCaseQueryKey(["/api/v1/admin/stores"])).toBe(false)
    expect(isCaseQueryKey([1])).toBe(false)
  })

  it("ánh xạ tab sang tham số", () => {
    expect(parseCaseTab("report")).toBe("report")
    expect(parseCaseTab("x")).toBe("open")
    expect(parseCaseTab(null)).toBe("open")
    expect(caseTabParams("open")).toEqual({ status: "ChoXuLy" })
    expect(caseTabParams("closed")).toEqual({ status: "DaXuLy" })
    expect(caseTabParams("dispute")).toEqual({
      kind: "dispute",
      status: "ChoXuLy",
    })
  })

  it("chọn đối tượng chính", () => {
    expect(caseSubject({ productId: "1", orderId: "2", storeId: "3" })).toEqual(
      { type: "product", id: "1" }
    )
    expect(
      caseSubject({ productId: null, orderId: "2", storeId: "3" })
    ).toEqual({ type: "order", id: "2" })
    expect(
      caseSubject({ productId: null, orderId: null, storeId: "3" })
    ).toEqual({ type: "store", id: "3" })
    expect(
      caseSubject({ productId: null, orderId: null, storeId: null })
    ).toBeUndefined()
  })

  it("nhận hành động đã biết", () => {
    expect(isKnownAction("NguoiMuaThang")).toBe(true)
    expect(isKnownAction("KhoaTaiKhoan")).toBe(false)
  })

  it("tách bằng chứng", () => {
    expect(splitEvidence(null)).toEqual([])
    expect(splitEvidence("https://a.vn/1.jpg, ảnh\nhttp://b.vn")).toEqual([
      { kind: "link", value: "https://a.vn/1.jpg" },
      { kind: "text", value: "ảnh" },
      { kind: "link", value: "http://b.vn" },
    ])
    expect(splitEvidence("javascript:alert(1)")).toEqual([
      { kind: "text", value: "javascript:alert(1)" },
    ])
  })
})

describe("bằng chứng theo bên gửi", () => {
  it("chỉ nhận URL http(s)", () => {
    expect(safeEvidenceUrl("https://cdn.anha.vn/a.jpg")).toBe(
      "https://cdn.anha.vn/a.jpg"
    )
    expect(safeEvidenceUrl(" http://a.vn/v.mp4 ")).toBe("http://a.vn/v.mp4")
    expect(safeEvidenceUrl("javascript:alert(1)")).toBeUndefined()
    expect(safeEvidenceUrl("data:text/html,x")).toBeUndefined()
    expect(safeEvidenceUrl("ftp://a.vn/x")).toBeUndefined()
    expect(safeEvidenceUrl("https://")).toBeUndefined()
  })

  it("nhóm theo người mua → cửa hàng → nhân viên, giữ thứ tự thời gian", () => {
    const entry = (
      evidenceId: string,
      submittedBy: "NguoiMua" | "CuaHang" | "NhanVien",
      submittedAt: string
    ) => ({ evidenceId, submittedBy, submittedAt })
    const groups = groupEvidenceBySide([
      entry("3", "NhanVien", "2026-11-03T00:00:00Z"),
      entry("2", "CuaHang", "2026-11-02T00:00:00Z"),
      entry("4", "NguoiMua", "2026-11-04T00:00:00Z"),
      entry("1", "NguoiMua", "2026-11-01T00:00:00Z"),
    ])
    expect(groups.map((group) => group.side)).toEqual([
      "NguoiMua",
      "CuaHang",
      "NhanVien",
    ])
    expect(groups[0]?.entries.map((item) => item.evidenceId)).toEqual([
      "1",
      "4",
    ])
    expect(
      groupEvidenceBySide([entry("9", "CuaHang", "2026-11-01T00:00:00Z")])
    ).toEqual([
      {
        side: "CuaHang",
        entries: [entry("9", "CuaHang", "2026-11-01T00:00:00Z")],
      },
    ])
    expect(groupEvidenceBySide([])).toEqual([])
  })
})

describe("phân trang con trỏ", () => {
  it("tiến, lùi và đặt lại", () => {
    let state = cursorReducer(initialCursorState, { type: "next", cursor: "a" })
    state = cursorReducer(state, { type: "next", cursor: "b" })
    expect(currentCursor(state)).toBe("b")
    state = cursorReducer(state, { type: "prev" })
    expect(currentCursor(state)).toBe("a")
    state = cursorReducer(state, { type: "prev" })
    expect(currentCursor(state)).toBeUndefined()
    expect(cursorReducer(state, { type: "prev" })).toBe(state)
    expect(cursorReducer(state, { type: "reset" })).toBe(initialCursorState)
  })
})

describe("kỳ thống kê", () => {
  const now = new Date("2026-11-29T10:00:00.000Z")

  it("không gửi tham số cho tất cả, period cho 7 ngày", () => {
    expect(buildPeriodParams({ preset: "all" }, now)).toBeUndefined()
    expect(buildPeriodParams({ preset: "last7Days" }, now)).toEqual({
      period: "last7Days",
    })
  })

  it("30 ngày dùng from/to và lùi to một phút", () => {
    expect(buildPeriodParams({ preset: "last30Days" }, now)).toEqual({
      from: "2026-10-30T09:59:00.000Z",
      to: "2026-11-29T09:59:00.000Z",
    })
  })

  it("khoảng tùy chọn bao gồm ngày cuối, không vượt hiện tại", () => {
    const params = buildPeriodParams(
      { preset: "custom", fromDate: "2026-09-01", toDate: "2026-09-30" },
      now
    )
    expect(params?.from).toBe(new Date(2026, 8, 1).toISOString())
    expect(params?.to).toBe(new Date(2026, 9, 1).toISOString())
    const capped = buildPeriodParams(
      { preset: "custom", fromDate: "2026-11-01", toDate: "2026-12-31" },
      now
    )
    expect(capped?.to).toBe("2026-11-29T09:59:00.000Z")
  })

  it("từ chối khoảng không hợp lệ", () => {
    expect(buildPeriodParams({ preset: "custom" }, now)).toBeNull()
    expect(
      buildPeriodParams(
        { preset: "custom", fromDate: "2026-02-30", toDate: "2026-03-01" },
        now
      )
    ).toBeNull()
    expect(
      buildPeriodParams(
        { preset: "custom", fromDate: "2026-12-10", toDate: "2026-12-20" },
        now
      )
    ).toBeNull()
  })
})

describe("định dạng số", () => {
  it("định dạng VND và phần trăm", () => {
    expect(formatVnd("4512000000", "vi-VN")).toMatch(/4\.512\.000\.000/)
    expect(formatVnd("1.5", "vi-VN")).toBe("—")
    expect(formatVnd(null, "vi-VN")).toBe("—")
    expect(formatPercent(0.043, "en-US")).toBe("4.3%")
    expect(formatPercent(null, "en-US")).toBe("—")
  })

  it("tính tỷ lệ, chênh lệch và chiều cao cột", () => {
    expect(ratio(1, 4)).toBe(0.25)
    expect(ratio(1, 0)).toBeNull()
    expect(
      growthDelta([
        { totalUsers: 10, totalStores: 2 },
        { totalUsers: 15, totalStores: 3 },
      ])
    ).toEqual({ users: 5, stores: 1 })
    expect(growthDelta([])).toBeUndefined()
    expect(barPercent(50, 100)).toBe(50)
    expect(barPercent(1, 1000)).toBe(2)
    expect(barPercent(0, 100)).toBe(0)
    expect(barPercent(5, 0)).toBe(0)
  })
})
