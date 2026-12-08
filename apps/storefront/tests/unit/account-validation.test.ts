import { describe, expect, it } from "vitest"

import {
  addressFormSchema,
  addressToFormValues,
  changePasswordFormSchema,
  emptyAddressForm,
  loginFormSchema,
  profileFormSchema,
  vietnamToday,
  recoveryFormSchema,
  registerFormSchema,
  resetFormSchema,
  toAddressRequest,
  toChangePasswordRequest,
  toProfileRequest,
  toRecoveryRequest,
  toRegisterRequest,
  toResetRequest,
} from "@/lib/validation/account"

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
    email: " buyer@anha.vn ",
    phone: "0900000123",
    password: "secret123",
    confirmPassword: "secret123",
  }

  it("ánh xạ form sang request đăng ký đã cắt khoảng trắng", () => {
    expect(registerFormSchema.safeParse(valid).success).toBe(true)
    expect(toRegisterRequest(valid)).toEqual({
      email: "buyer@anha.vn",
      phone: "0900000123",
      password: "secret123",
    })
  })

  it("báo lỗi số điện thoại, mật khẩu ngắn và xác nhận không khớp", () => {
    expect(
      issues(
        registerFormSchema.safeParse({
          ...valid,
          phone: "123",
          password: "short",
          confirmPassword: "other",
        })
      )
    ).toEqual({
      phone: "phone",
      password: "passwordMin",
      confirmPassword: "mismatch",
    })
    expect(
      issues(registerFormSchema.safeParse({ ...valid, confirmPassword: "x" }))
    ).toEqual({ confirmPassword: "mismatch" })
  })

  it("giới hạn độ dài email theo hợp đồng", () => {
    const email = `${"a".repeat(251)}@b.vn`
    expect(issues(registerFormSchema.safeParse({ ...valid, email }))).toEqual({
      email: "tooLong",
    })
  })
})

describe("khôi phục và đặt lại mật khẩu", () => {
  it("ánh xạ email khôi phục", () => {
    expect(recoveryFormSchema.safeParse({ email: "x" }).success).toBe(false)
    expect(toRecoveryRequest({ email: " a@b.vn " })).toEqual({
      email: "a@b.vn",
    })
  })

  it("kiểm tra OTP 6 số và mật khẩu khớp", () => {
    const values = {
      email: "a@b.vn",
      otp: " 123456 ",
      newPassword: "newpass123",
      confirmPassword: "newpass123",
    }
    expect(resetFormSchema.safeParse(values).success).toBe(true)
    expect(toResetRequest(values)).toEqual({ ...values, otp: "123456" })
    expect(
      issues(
        resetFormSchema.safeParse({
          ...values,
          otp: "12ab",
          confirmPassword: "khac",
        })
      )
    ).toEqual({ otp: "otp", confirmPassword: "mismatch" })
  })
})

describe("hồ sơ và đổi mật khẩu", () => {
  it("cắt khoảng trắng tên, ô trống ngày sinh/giới tính gửi null", () => {
    expect(
      issues(
        profileFormSchema.safeParse({ name: "   ", birthDate: "", gender: "" })
      )
    ).toEqual({ name: "required" })
    expect(
      toProfileRequest({ name: " Minh Anh ", birthDate: "", gender: "" })
    ).toEqual({ name: "Minh Anh", birthDate: null, gender: null })
    expect(
      toProfileRequest({ name: "A", birthDate: "2002-08-15", gender: "Nu" })
    ).toEqual({ name: "A", birthDate: "2002-08-15", gender: "Nu" })
  })

  it("ngày sinh phải hợp lệ, trước hôm nay và không trước 1900", () => {
    const parse = (birthDate: string) =>
      issues(profileFormSchema.safeParse({ name: "A", birthDate, gender: "" }))
    for (const birthDate of [
      vietnamToday(),
      "2999-01-01",
      "1899-12-31",
      "2002-02-30",
      "15/08/2002",
    ])
      expect(parse(birthDate)).toEqual({ birthDate: "birthDate" })
    expect(parse("1900-01-01")).toEqual({})
    expect(vietnamToday(new Date("2026-12-07T18:30:00Z"))).toBe("2026-12-08")
  })

  it("đổi mật khẩu yêu cầu xác nhận khớp", () => {
    const values = {
      currentPassword: "old",
      newPassword: "newpass123",
      confirmPassword: "newpass123",
    }
    expect(changePasswordFormSchema.safeParse(values).success).toBe(true)
    expect(toChangePasswordRequest(values)).toEqual(values)
    expect(
      issues(
        changePasswordFormSchema.safeParse({
          ...values,
          newPassword: "1234567",
          confirmPassword: "1234567",
        })
      )
    ).toEqual({ newPassword: "passwordMin" })
  })
})

describe("địa chỉ", () => {
  const values = {
    recipientName: " Nguyễn Minh Anh ",
    phone: "0900000123",
    provinceCode: "48",
    wardCode: "20194",
    detail: " 18 Nguyễn Văn Linh ",
    type: "NhaRieng" as const,
    makeDefault: true,
  }

  it("ánh xạ form sang BuyerAccountAddressInput, bỏ cờ mặc định", () => {
    expect(addressFormSchema.safeParse(values).success).toBe(true)
    expect(toAddressRequest(values)).toEqual({
      recipientName: "Nguyễn Minh Anh",
      phone: "0900000123",
      provinceCode: "48",
      wardCode: "20194",
      detail: "18 Nguyễn Văn Linh",
      type: "NhaRieng",
    })
  })

  it("form trống báo lỗi từng trường", () => {
    expect(issues(addressFormSchema.safeParse(emptyAddressForm))).toEqual({
      recipientName: "required",
      phone: "required",
      provinceCode: "province",
      wardCode: "ward",
      detail: "required",
    })
  })

  it("đưa địa chỉ đã lưu về giá trị form", () => {
    expect(
      addressToFormValues({
        addressId: "1",
        recipientName: "A",
        address: "36 Bạch Đằng",
        phone: "0900000123",
        isDefault: false,
        provinceCode: "48",
        wardCode: "20194",
        detail: "36 Bạch Đằng",
        type: "VanPhong",
      })
    ).toEqual({
      recipientName: "A",
      phone: "0900000123",
      provinceCode: "48",
      wardCode: "20194",
      detail: "36 Bạch Đằng",
      type: "VanPhong",
      makeDefault: false,
    })
    expect(
      addressToFormValues({
        addressId: "2",
        recipientName: "B",
        address: "x",
        phone: "0900000123",
        isDefault: true,
      })
    ).toMatchObject({
      provinceCode: "",
      wardCode: "",
      detail: "",
      type: "NhaRieng",
      makeDefault: true,
    })
  })
})
