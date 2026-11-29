import { describe, expect, it } from "vitest"

import {
  countDraftChanges,
  fromLocalInput,
  getItemStatus,
  groupItemsByKind,
  isScheduleOrdered,
  moveId,
  toLocalInput,
  type HomepageItem,
} from "@/components/admin-content/homepage-helpers"

function item(overrides: Partial<HomepageItem> = {}): HomepageItem {
  return {
    itemId: "1",
    kind: "banner",
    title: "Banner",
    imageUrl: "/a.webp",
    targetUrl: "/khuyen-mai",
    categoryIds: [],
    enabled: true,
    startsAt: null,
    endsAt: null,
    ...overrides,
  }
}

const now = Date.parse("2026-11-20T10:00:00.000Z")

describe("getItemStatus", () => {
  it("phân loại tắt, lên lịch, hết hạn và đang chạy", () => {
    expect(getItemStatus(item({ enabled: false }), now)).toBe("off")
    expect(
      getItemStatus(item({ startsAt: "2026-11-21T00:00:00.000Z" }), now)
    ).toBe("scheduled")
    expect(
      getItemStatus(item({ endsAt: "2026-11-20T10:00:00.000Z" }), now)
    ).toBe("expired")
    expect(
      getItemStatus(
        item({
          startsAt: "2026-11-01T00:00:00.000Z",
          endsAt: "2026-12-01T00:00:00.000Z",
        }),
        now
      )
    ).toBe("running")
  })
})

describe("groupItemsByKind", () => {
  it("nhóm theo loại và giữ thứ tự", () => {
    const groups = groupItemsByKind([
      item({ itemId: "1" }),
      item({ itemId: "2", kind: "ad" }),
      item({ itemId: "3", kind: "category-section" }),
      item({ itemId: "4" }),
    ])
    expect(groups.banner.map((entry) => entry.itemId)).toEqual(["1", "4"])
    expect(groups.ad).toHaveLength(1)
    expect(groups["category-section"]).toHaveLength(1)
  })
})

describe("moveId", () => {
  it("đổi chỗ và giữ nguyên khi vượt biên", () => {
    expect(moveId(["a", "b", "c"], 1, -1)).toEqual(["b", "a", "c"])
    expect(moveId(["a", "b", "c"], 1, 1)).toEqual(["a", "c", "b"])
    expect(moveId(["a", "b"], 0, -1)).toEqual(["a", "b"])
    expect(moveId(["a", "b"], 5, 1)).toEqual(["a", "b"])
  })
})

describe("countDraftChanges", () => {
  const a = item({ itemId: "a" })
  const b = item({ itemId: "b", title: "B" })

  it("đếm toàn bộ khi chưa xuất bản", () => {
    expect(countDraftChanges({ items: [a, b] }, null)).toBe(2)
  })

  it("đếm thêm, sửa, xóa", () => {
    const published = { items: [a, b] }
    expect(countDraftChanges({ items: [a, b] }, published)).toBe(0)
    expect(
      countDraftChanges(
        { items: [{ ...a, title: "Mới" }, item({ itemId: "c" })] },
        published
      )
    ).toBe(3)
  })

  it("chỉ đổi thứ tự tính là một thay đổi", () => {
    expect(countDraftChanges({ items: [b, a] }, { items: [a, b] })).toBe(1)
  })
})

describe("chuyển đổi thời gian form", () => {
  it("chuyển qua lại giữa ISO và datetime-local", () => {
    const iso = new Date(2027, 0, 15, 8, 5).toISOString()
    expect(toLocalInput(iso)).toBe("2027-01-15T08:05")
    expect(fromLocalInput("2027-01-15T08:05")).toBe(iso)
    expect(toLocalInput(null)).toBe("")
    expect(toLocalInput("không hợp lệ")).toBe("")
    expect(fromLocalInput("")).toBeNull()
    expect(fromLocalInput("abc")).toBeNull()
  })

  it("kiểm tra thứ tự lịch", () => {
    expect(isScheduleOrdered("2027-01-15T08:00", "2027-01-10T08:00")).toBe(
      false
    )
    expect(isScheduleOrdered("2027-01-15T08:00", "2027-01-15T08:00")).toBe(
      false
    )
    expect(isScheduleOrdered("2027-01-15T08:00", "2027-01-16T08:00")).toBe(true)
    expect(isScheduleOrdered("", "2027-01-16T08:00")).toBe(true)
  })
})
