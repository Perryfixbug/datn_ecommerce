import { describe, expect, it } from "vitest"

import {
  getApiErrorKind,
  getApiErrorMessage,
} from "@/components/admin-shell/api-error"
import {
  createLoginSchema,
  createRecoverySchema,
} from "@/components/admin-shell/auth-schemas"
import {
  buildCustomRange,
  buildPresetRange,
  growthDelta,
  inclusiveEnd,
  ratio,
} from "@/components/admin-shell/dashboard-range"
import {
  formatBadgeCount,
  isNavItemActive,
  NAV_GROUPS,
} from "@/components/admin-shell/nav-config"
import {
  groupByDay,
  notificationIconKey,
  notificationTargetHref,
} from "@/components/admin-shell/notification-helpers"

const messages = {
  emailRequired: "required",
  emailInvalid: "invalid",
  passwordRequired: "password",
  otpInvalid: "otp",
  passwordMin: "min",
  passwordMismatch: "mismatch",
}

describe("getApiErrorKind", () => {
  it("phân loại 404, 403 và lỗi khác", () => {
    expect(getApiErrorKind({ response: { status: 404 } })).toBe("notOpen")
    expect(getApiErrorKind({ response: { status: 403 } })).toBe("forbidden")
    expect(getApiErrorKind({ response: { status: 500 } })).toBe("generic")
    expect(getApiErrorKind(new Error("network"))).toBe("generic")
    expect(getApiErrorKind(null)).toBe("generic")
  })

  it("đọc thông điệp backend nếu có", () => {
    expect(
      getApiErrorMessage({ response: { data: { message: "Lỗi nghiệp vụ" } } })
    ).toBe("Lỗi nghiệp vụ")
    expect(getApiErrorMessage({ response: { data: { message: " " } } })).toBe(
      undefined
    )
    expect(getApiErrorMessage({ response: { data: "text" } })).toBe(undefined)
    expect(getApiErrorMessage(undefined)).toBe(undefined)
  })
})

describe("nav-config", () => {
  it("đánh dấu mục đang mở theo ranh giới đường dẫn", () => {
    expect(isNavItemActive("/stores", "/stores")).toBe(true)
    expect(isNavItemActive("/stores/12", "/stores")).toBe(true)
    expect(isNavItemActive("/stores/", "/stores")).toBe(true)
    expect(isNavItemActive("/case-history", "/cases")).toBe(false)
    expect(isNavItemActive("/cases?status=ChoXuLy", "/cases")).toBe(true)
  })

  it("chỉ hiển thị badge khi có số dương", () => {
    expect(formatBadgeCount(undefined)).toBeNull()
    expect(formatBadgeCount(0)).toBeNull()
    expect(formatBadgeCount(Number.NaN)).toBeNull()
    expect(formatBadgeCount(7)).toBe("7")
    expect(formatBadgeCount(120)).toBe("99+")
  })

  it("giữ đủ nhóm và tuyến của shell", () => {
    expect(NAV_GROUPS.map((group) => group.key)).toEqual([
      "overview",
      "groupOperations",
      "groupContent",
      "groupMonitoring",
    ])
    expect(
      NAV_GROUPS.flatMap((group) => group.items.map((item) => item.href))
    ).toEqual([
      "/dashboard",
      "/stores",
      "/accounts",
      "/cases",
      "/delivery-simulation",
      "/categories",
      "/homepage",
      "/analytics",
      "/case-history",
      "/notifications",
    ])
  })
})

describe("dashboard-range", () => {
  const now = new Date(2026, 10, 24, 15, 30, 0)

  it("dùng period của API cho 7 ngày", () => {
    expect(buildPresetRange("last7Days", now)).toEqual({ period: "last7Days" })
  })

  it("tính hôm nay từ 00:00 địa phương tới trước thời điểm hiện tại", () => {
    const range = buildPresetRange("today", now)
    expect(range.from).toBe(new Date(2026, 10, 24).toISOString())
    expect(new Date(range.to!).getTime()).toBeLessThan(now.getTime())
  })

  it("tính 30 ngày và luôn giữ from trước to", () => {
    const range = buildPresetRange("last30Days", now)
    const span = new Date(range.to!).getTime() - new Date(range.from!).getTime()
    expect(span).toBe(30 * 24 * 60 * 60 * 1000)
    const midnight = new Date(2026, 10, 24, 0, 0, 1)
    const early = buildPresetRange("today", midnight)
    expect(new Date(early.from!).getTime()).toBeLessThan(
      new Date(early.to!).getTime()
    )
  })

  it("kiểm tra khoảng tùy chọn", () => {
    expect(buildCustomRange("", "2026-11-20", now)).toEqual({
      error: "missing",
    })
    expect(buildCustomRange("2026-11-20", "2026-11-10", now)).toEqual({
      error: "order",
    })
    expect(buildCustomRange("2026-12-01", "2026-12-05", now)).toEqual({
      error: "order",
    })
    expect(buildCustomRange("2026-11-01", "2026-11-10", now)).toEqual({
      range: {
        from: new Date(2026, 10, 1).toISOString(),
        to: new Date(2026, 10, 11).toISOString(),
      },
    })
    const today = buildCustomRange("2026-11-20", "2026-11-24", now)
    expect("range" in today && new Date(today.range.to!) < now).toBe(true)
  })

  it("tính tỷ lệ, chênh lệch và ngày cuối hiển thị", () => {
    expect(ratio(3, 4)).toBe(0.75)
    expect(ratio(1, 0)).toBeNull()
    expect(
      growthDelta(
        [
          { totalUsers: 10, totalStores: 2 },
          { totalUsers: 15, totalStores: 3 },
        ],
        "totalUsers"
      )
    ).toBe(5)
    expect(growthDelta([{ totalUsers: 1 }], "totalUsers")).toBeNull()
    expect(inclusiveEnd("2026-11-25T00:00:00.000Z").toISOString()).toBe(
      "2026-11-24T23:59:59.999Z"
    )
  })
})

describe("notification-helpers", () => {
  it("nhóm thông báo theo hôm nay và trước đó", () => {
    const now = new Date(2026, 10, 24, 12)
    const items = [
      { id: "1", sentAt: new Date(2026, 10, 24, 9).toISOString() },
      { id: "2", sentAt: new Date(2026, 10, 23, 23).toISOString() },
    ]
    const groups = groupByDay(items, now)
    expect(groups.today.map((item) => item.id)).toEqual(["1"])
    expect(groups.earlier.map((item) => item.id)).toEqual(["2"])
  })

  it("chọn biểu tượng theo loại, mặc định là chuông", () => {
    expect(notificationIconKey("TranhChap")).toBe("case")
    expect(notificationIconKey("BaoCao")).toBe("report")
    expect(notificationIconKey("HeThong")).toBe("bell")
  })

  it("dẫn thông báo có đích cửa hàng tới trang duyệt", () => {
    expect(notificationTargetHref({ kind: "store", id: "42" })).toBe(
      "/stores/42"
    )
    expect(notificationTargetHref(null)).toBeNull()
  })
})

describe("auth-schemas", () => {
  it("kiểm tra form đăng nhập", () => {
    const schema = createLoginSchema(messages)
    expect(schema.safeParse({ email: "", password: "x" }).success).toBe(false)
    expect(
      schema.safeParse({ email: "staff@anha.vn", password: "x" }).success
    ).toBe(true)
  })

  it("kiểm tra OTP, độ dài và mật khẩu xác nhận", () => {
    const schema = createRecoverySchema(messages)
    const valid = {
      email: "staff@anha.vn",
      otp: "123456",
      newPassword: "password1",
      confirmPassword: "password1",
    }
    expect(schema.safeParse(valid).success).toBe(true)
    const mismatch = schema.safeParse({ ...valid, confirmPassword: "other" })
    expect(mismatch.success).toBe(false)
    expect(mismatch.error?.issues[0]?.message).toBe("mismatch")
    expect(schema.safeParse({ ...valid, otp: "12a456" }).success).toBe(false)
    expect(
      schema.safeParse({
        ...valid,
        newPassword: "short",
        confirmPassword: "short",
      }).success
    ).toBe(false)
  })
})
