import * as shop from "@shared/api-contract/shop"
import type {
  SellerAuthRecoverMutationBody,
  SellerAuthRegisterMutationBody,
  SellerAuthResetMutationBody,
} from "@shared/api-client/shop"
import { z } from "zod"

// Schema form đăng nhập/đăng ký/quên mật khẩu của người bán. Giới hạn và regex
// lấy từ hằng số sinh trong `@shared/api-contract` (endpoint
// `/api/v1/seller/auth/*`) để không lặp lại nguồn hợp đồng HTTP; thông báo lỗi
// là khóa i18n trong namespace `account.errors`.

type AuthErrorKey =
  | "required"
  | "email"
  | "tooLong"
  | "phone"
  | "passwordMin"
  | "passwordMax"
  | "otp"
  | "mismatch"

const err = (key: AuthErrorKey) => ({ message: key })

const email = (max: number) =>
  z
    .string()
    .trim()
    .min(1, err("required"))
    .max(max, err("tooLong"))
    .pipe(z.email(err("email")))

const password = (min: number, max: number) =>
  z
    .string()
    .min(1, err("required"))
    .min(min, err("passwordMin"))
    .max(max, err("passwordMax"))

/** Đăng nhập dùng chung `/api/v1/auth/login`, chỉ nhận email. */
export const loginFormSchema = z.object({
  email: email(shop.sellerAuthRegisterBodyEmailMax),
  password: z.string().min(1, err("required")),
})
export type LoginFormValues = z.infer<typeof loginFormSchema>

export const registerFormSchema = z
  .object({
    email: email(shop.sellerAuthRegisterBodyEmailMax),
    phone: z
      .string()
      .trim()
      .min(1, err("required"))
      .regex(shop.sellerAuthRegisterBodyPhoneRegExp, err("phone")),
    password: password(
      shop.sellerAuthRegisterBodyPasswordMin,
      shop.sellerAuthRegisterBodyPasswordMax
    ),
    confirmPassword: z.string().min(1, err("required")),
  })
  .refine((value) => value.password === value.confirmPassword, {
    ...err("mismatch"),
    path: ["confirmPassword"],
  })
export type RegisterFormValues = z.input<typeof registerFormSchema>

export function toRegisterRequest(
  values: RegisterFormValues
): SellerAuthRegisterMutationBody {
  return {
    email: values.email.trim(),
    phone: values.phone.trim(),
    password: values.password,
  }
}

export function toRecoveryRequest(values: {
  email: string
}): SellerAuthRecoverMutationBody {
  return { email: values.email.trim() }
}

export const resetFormSchema = z
  .object({
    email: email(shop.sellerAuthResetBodyEmailMax),
    otp: z
      .string()
      .trim()
      .min(1, err("required"))
      .regex(shop.sellerAuthResetBodyOtpRegExp, err("otp")),
    newPassword: password(
      shop.sellerAuthResetBodyNewPasswordMin,
      shop.sellerAuthResetBodyNewPasswordMax
    ),
    confirmPassword: z.string().min(1, err("required")),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    ...err("mismatch"),
    path: ["confirmPassword"],
  })
export type ResetFormValues = z.input<typeof resetFormSchema>

export function toResetRequest(
  values: ResetFormValues
): SellerAuthResetMutationBody {
  return {
    email: values.email.trim(),
    otp: values.otp.trim(),
    newPassword: values.newPassword,
    confirmPassword: values.confirmPassword,
  }
}
