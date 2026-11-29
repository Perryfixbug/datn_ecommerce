import { describe, expect, it } from "vitest"

import {
  loginFormSchema,
  registerFormSchema,
  resetFormSchema,
  toRecoveryRequest,
  toRegisterRequest,
  toResetRequest,
} from "@/lib/validation/seller-auth"

// Giữ lỗi đầu tiên của mỗi trường, giống cách zodResolver hiển thị lỗi.
function issues(result: {
  success: boolean
  error?: { issues: { path: PropertyKey[]; message: string }[] }
}) {
  const fields: Record<string, string> = {}
  for (const issue of result.error?.issues ?? []) {
    const key = issue.path.join(".")
    if (!(key in fields)) fields[key] = issue.message
  }
  return fields
}

describe("loginFormSchema", () => {
  it("chấp nhận email và mật khẩu", () => {
    expect(
      loginFormSchema.safeParse({ email: "a@b.vn", password: "x" }).success
    ).toBe(true)
  })

  it("trả khóa lỗi i18n cho trường trống và email sai", () => {
    expect(
      issues(loginFormSchema.safeParse({ email: "", password: "" }))
    ).toEqual({ email: "required", password: "required" })
    expect(
      issues(loginFormSchema.safeParse({ email: "abc", password: "x" }))
    ).toEqual({ email: "email" })
  })
})

describe("registerFormSchema", () => {
  const valid = {
    email: " seller@anha.vn ",
    phone: "0900000123",
    password: "secret123",
    confirmPassword: "secret123",
  }

  it("ánh xạ form sang request đăng ký người bán đã cắt khoảng trắng", () => {
    expect(registerFormSchema.safeParse(valid).success).toBe(true)
    expect(toRegisterRequest({ ...valid, phone: " 0900000123 " })).toEqual({
      email: "seller@anha.vn",
      phone: "0900000123",
      password: "secret123",
    })
  })

  it("báo lỗi số điện thoại, mật khẩu ngắn và xác nhận không khớp", () => {
    expect(
      issues(
        registerFormSchema.safeParse({
          ...valid,
          phone: "12345",
          password: "short",
          confirmPassword: "short",
        })
      )
    ).toEqual({ phone: "phone", password: "passwordMin" })
    expect(
      issues(
        registerFormSchema.safeParse({ ...valid, confirmPassword: "khac1234" })
      )
    ).toEqual({ confirmPassword: "mismatch" })
  })
})

describe("resetFormSchema", () => {
  const valid = {
    email: " seller@anha.vn ",
    otp: " 123456 ",
    newPassword: "newsecret1",
    confirmPassword: "newsecret1",
  }

  it("ánh xạ form sang request khôi phục và đặt lại mật khẩu", () => {
    expect(resetFormSchema.safeParse(valid).success).toBe(true)
    expect(toRecoveryRequest({ email: " seller@anha.vn " })).toEqual({
      email: "seller@anha.vn",
    })
    expect(toResetRequest(valid)).toEqual({
      email: "seller@anha.vn",
      otp: "123456",
      newPassword: "newsecret1",
      confirmPassword: "newsecret1",
    })
  })

  it("báo lỗi OTP sai định dạng và mật khẩu xác nhận lệch", () => {
    expect(
      issues(resetFormSchema.safeParse({ ...valid, otp: "12ab" }))
    ).toEqual({ otp: "otp" })
    expect(
      issues(
        resetFormSchema.safeParse({ ...valid, confirmPassword: "khac12345" })
      )
    ).toEqual({ confirmPassword: "mismatch" })
  })
})
