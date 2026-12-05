import { describe, expect, it } from "vitest"

import {
  buildLiveInput,
  emptyLiveForm,
  liveDuration,
  liveStatusTone,
  maskKey,
  MAX_LIVE_PRODUCTS,
  nextPinned,
} from "@/components/seller-growth/livestream-helpers"

describe("livestream helpers", () => {
  it("kiểm tra form tạo phiên và chuẩn hóa payload", () => {
    expect(buildLiveInput(emptyLiveForm()).errors).toEqual({
      title: "required",
      coverImageUrl: "required",
    })
    const ok = buildLiveInput({
      title: "  Xả kho  ",
      coverImageUrl: " https://cdn.test/a.jpg ",
      source: "OBS",
      productIds: ["1", "1", "2"],
    })
    expect(ok.data).toEqual({
      title: "Xả kho",
      coverImageUrl: "https://cdn.test/a.jpg",
      source: "OBS",
      productIds: ["1", "2"],
    })
    const bad = buildLiveInput({
      title: "a".repeat(151),
      coverImageUrl: "ftp://x",
      source: "Camera",
      productIds: Array.from({ length: MAX_LIVE_PRODUCTS + 1 }, (_, i) =>
        String(i + 1)
      ),
    })
    expect(bad.data).toBeUndefined()
    expect(bad.errors).toEqual({
      title: "tooLong",
      coverImageUrl: "urlFormat",
      productIds: "tooMany",
    })
  })

  it("tính thời lượng, che key, đổi ghim và màu trạng thái", () => {
    const start = "2026-12-05T10:00:00.000Z"
    expect(liveDuration(null, null)).toBeNull()
    expect(liveDuration(start, "2026-12-05T10:01:05.000Z")).toBe("1:05")
    expect(
      liveDuration(start, null, Date.parse("2026-12-05T12:03:09.000Z"))
    ).toBe("2:03:09")
    expect(maskKey("abc")).toBe("••••")
    expect(maskKey("sk_secret1234")).toBe(`${"•".repeat(12)}1234`)
    expect(nextPinned(null, "1")).toBe("1")
    expect(nextPinned("1", "1")).toBeNull()
    expect(liveStatusTone("DangPhat")).toBe("green")
  })
})
