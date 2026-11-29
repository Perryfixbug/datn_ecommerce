import { describe, expect, it } from "vitest"

import {
  evidenceList,
  newestFirst,
  returnRequestBody,
  returnShipmentBody,
  returnWindowOpen,
  timestampRows,
} from "@/components/commerce/order-helpers"

const valid = {
  reason: " Hàng lỗi ",
  description: " Chân ghế bị nứt ",
  evidence:
    "https://cdn.example/a.jpg\n\n/uploads/b.mp4\nhttps://cdn.example/a.jpg",
  bearer: "NguoiBan" as const,
}

describe("yêu cầu hoàn hàng", () => {
  it("tách URL bằng chứng theo dòng, bỏ trống và trùng", () => {
    expect(evidenceList(valid.evidence)).toEqual([
      "https://cdn.example/a.jpg",
      "/uploads/b.mp4",
    ])
  })

  it("chuyển form hợp lệ sang body theo hợp đồng", () => {
    expect(returnRequestBody(valid)).toEqual({
      ok: true,
      data: {
        reason: "Hàng lỗi",
        description: "Chân ghế bị nứt",
        evidenceUrls: ["https://cdn.example/a.jpg", "/uploads/b.mp4"],
        returnShippingFeeBearer: "NguoiBan",
      },
    })
  })

  it("báo trường sai: thiếu bên chịu phí, URL không hợp lệ hoặc quá 6 URL", () => {
    const result = returnRequestBody({
      reason: "  ",
      description: "x",
      evidence: "http://insecure.example/a.jpg",
      bearer: "",
    })
    expect(result.ok).toBe(false)
    if (!result.ok)
      expect(result.fields.sort()).toEqual([
        "evidenceUrls",
        "reason",
        "returnShippingFeeBearer",
      ])
    const many = Array.from(
      { length: 7 },
      (_, index) => `https://cdn.example/${index}.jpg`
    ).join("\n")
    expect(returnRequestBody({ ...valid, evidence: many })).toEqual({
      ok: false,
      fields: ["evidenceUrls"],
    })
    expect(returnRequestBody({ ...valid, evidence: "" })).toEqual({
      ok: false,
      fields: ["evidenceUrls"],
    })
    expect(
      returnRequestBody({ ...valid, evidence: "//cdn.example/a.jpg" }).ok
    ).toBe(false)
  })

  it("mã vận đơn gửi trả là tùy chọn", () => {
    expect(returnShipmentBody("  ")).toEqual({ ok: true, data: {} })
    expect(returnShipmentBody(" GHN-123.4 ")).toEqual({
      ok: true,
      data: { trackingCode: "GHN-123.4" },
    })
    expect(returnShipmentBody("có dấu cách")).toEqual({ ok: false })
    expect(returnShipmentBody("a".repeat(51))).toEqual({ ok: false })
  })

  it("hạn yêu cầu hoàn còn hiệu lực", () => {
    const now = new Date("2026-11-29T00:00:00Z")
    expect(returnWindowOpen("2026-11-30T00:00:00Z", now)).toBe(true)
    expect(returnWindowOpen("2026-11-28T00:00:00Z", now)).toBe(false)
    expect(returnWindowOpen(null, now)).toBe(false)
  })
})

describe("dòng thời gian và mốc", () => {
  it("hiển thị sự kiện mới nhất trước, giữ thứ tự khi trùng thời điểm", () => {
    const events = [
      { id: "a", occurredAt: "2026-11-24T01:00:00Z" },
      { id: "b", occurredAt: "2026-11-24T03:00:00Z" },
      { id: "c", occurredAt: "2026-11-24T03:00:00Z" },
    ]
    expect(newestFirst(events).map((event) => event.id)).toEqual([
      "c",
      "b",
      "a",
    ])
  })

  it("chỉ liệt kê mốc đã có giá trị theo vòng đời đơn", () => {
    expect(
      timestampRows({
        placedAt: "2026-11-24T01:00:00Z",
        confirmedAt: null,
        shippedAt: null,
        expectedDeliveryDate: "2026-11-27",
        deliveredAt: null,
        autoCompleteAt: "2026-12-01T01:00:00Z",
        receivedAt: null,
        receiptConfirmedBy: null,
        returnDeadlineAt: null,
        cancelledAt: "2026-11-24T02:00:00Z",
      })
    ).toEqual([
      { key: "placedAt", value: "2026-11-24T01:00:00Z" },
      { key: "expectedDeliveryDate", value: "2026-11-27" },
      { key: "cancelledAt", value: "2026-11-24T02:00:00Z" },
    ])
  })
})
