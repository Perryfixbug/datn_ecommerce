import { z } from "zod"

// Schema form phía giao diện. API đăng nhập (`LoginBody`) không đặt ràng buộc
// độ dài nên chỉ kiểm tra bắt buộc nhập và định dạng email; thông điệp lỗi được
// truyền vào để giữ chữ giao diện trong messages.
export type AuthMessages = {
  emailRequired: string
  emailInvalid: string
  passwordRequired: string
  otpInvalid: string
  passwordMin: string
  passwordMismatch: string
}

export const PASSWORD_MIN = 8

export function createLoginSchema(m: AuthMessages) {
  return z.object({
    email: z.string().trim().min(1, m.emailRequired).email(m.emailInvalid),
    password: z.string().min(1, m.passwordRequired),
  })
}
export type LoginValues = z.infer<ReturnType<typeof createLoginSchema>>

/**
 * Form khôi phục mật khẩu nhân viên. Hợp đồng admin chưa có endpoint khôi phục
 * nên đây chỉ là kiểm tra đầu vào trên giao diện, không phải schema HTTP.
 */
export function createRecoverySchema(m: AuthMessages) {
  return z
    .object({
      email: z.string().trim().min(1, m.emailRequired).email(m.emailInvalid),
      otp: z.string().regex(/^[0-9]{6}$/, m.otpInvalid),
      newPassword: z.string().min(PASSWORD_MIN, m.passwordMin),
      confirmPassword: z.string().min(1, m.passwordRequired),
    })
    .refine((value) => value.newPassword === value.confirmPassword, {
      path: ["confirmPassword"],
      message: m.passwordMismatch,
    })
}
export type RecoveryValues = z.infer<ReturnType<typeof createRecoverySchema>>
