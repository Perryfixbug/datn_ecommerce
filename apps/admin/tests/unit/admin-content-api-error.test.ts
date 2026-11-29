import { describe, expect, it } from "vitest"

import {
  apiErrorKind,
  normalizeFieldName,
  readApiError,
} from "@/components/admin-content/api-error"

describe("readApiError", () => {
  it("đọc status, code, message và lỗi field", () => {
    const info = readApiError({
      response: {
        status: 409,
        data: {
          error: {
            code: "CONFLICT",
            message: "Tên danh mục đã tồn tại trong cùng cấp",
            details: [
              { field: "body.name", code: "x", message: "Trùng tên" },
              { code: "y", message: "Không có field" },
              "lạ",
            ],
          },
        },
      },
    })
    expect(info).toEqual({
      status: 409,
      code: "CONFLICT",
      message: "Tên danh mục đã tồn tại trong cùng cấp",
      fields: [{ field: "body.name", message: "Trùng tên" }],
    })
    expect(apiErrorKind(info)).toBe("conflict")
  })

  it("chịu được lỗi không có response hoặc thân lỗi lạ", () => {
    expect(readApiError(new Error("x")).status).toBeNull()
    expect(readApiError(null).status).toBeNull()
    expect(readApiError({ response: { status: 404, data: "html" } })).toEqual({
      status: 404,
      code: null,
      message: null,
      fields: [],
    })
  })
})

describe("apiErrorKind", () => {
  const kind = (status: number | null) =>
    apiErrorKind({ status, code: null, message: null, fields: [] })

  it("ánh xạ status sang loại lỗi", () => {
    expect(kind(null)).toBe("network")
    expect(kind(404)).toBe("notFound")
    expect(kind(403)).toBe("forbidden")
    expect(kind(400)).toBe("validation")
    expect(kind(422)).toBe("validation")
    expect(kind(500)).toBe("unknown")
  })
})

describe("normalizeFieldName", () => {
  it("lấy phần cuối của đường dẫn field", () => {
    expect(normalizeFieldName("body.name")).toBe("name")
    expect(normalizeFieldName("/categoryIds/0")).toBe("0")
    expect(normalizeFieldName("title")).toBe("title")
  })
})
