import { describe, expect, it } from "vitest"

import { readAccountApiError } from "@/lib/validation/account-api-error"

const httpError = (status: number, data?: unknown) => ({
  response: { status, data },
})

describe("readAccountApiError", () => {
  it("phân loại theo mã HTTP", () => {
    expect(readAccountApiError(httpError(404)).kind).toBe("notOpen")
    expect(readAccountApiError(httpError(401)).kind).toBe("unauthorized")
    expect(readAccountApiError(httpError(403)).kind).toBe("forbidden")
    expect(readAccountApiError(httpError(502)).kind).toBe("server")
    expect(readAccountApiError(httpError(409)).kind).toBe("request")
    expect(readAccountApiError(new Error("offline")).kind).toBe("network")
    expect(readAccountApiError(null).kind).toBe("network")
  })

  it("đọc thông báo và lỗi theo trường từ CommonErrorResponse", () => {
    const result = readAccountApiError(
      httpError(400, {
        error: {
          code: "VALIDATION",
          message: "Dữ liệu không hợp lệ",
          details: [
            { field: "phone", code: "pattern", message: "Sai số" },
            { field: "phone", code: "dup", message: "Bỏ qua" },
            { code: "x", message: "Không có trường" },
            "rác",
          ],
        },
      })
    )
    expect(result).toEqual({
      kind: "request",
      status: 400,
      message: "Dữ liệu không hợp lệ",
      fields: { phone: "Sai số" },
    })
  })

  it("bỏ qua thông báo rỗng", () => {
    expect(
      readAccountApiError(httpError(409, { error: { message: "  " } })).message
    ).toBeUndefined()
  })
})
