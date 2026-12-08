import * as shop from "@shared/api-contract/shop"
import type {
  BuyerAccountRegisterBuyerMutationBody as BuyerAccountRegisterInput,
  BuyerAccountRequestPasswordRecoveryMutationBody as BuyerAccountRecoveryInput,
  BuyerAccountResetPasswordMutationBody as BuyerAccountResetInput,
  BuyerProfileChangePasswordMutationBody as BuyerAccountPasswordChange,
  BuyerProfileCreateAddressMutationBody as BuyerAccountAddressInput,
  BuyerProfileListAddressesQueryResult,
  BuyerProfileUpdateProfileMutationBody as BuyerAccountProfileUpdate,
} from "@shared/api-client/shop"
import { z } from "zod"

type BuyerAccountAddress = BuyerProfileListAddressesQueryResult["items"][number]

// Schema form của khu vực tài khoản người mua. Giới hạn và regex lấy từ hằng số
// được sinh trong `@shared/api-contract` để không lặp lại nguồn hợp đồng HTTP;
// thông báo lỗi là khóa i18n trong namespace `account.errors`.

export type AccountErrorKey =
  | "required"
  | "email"
  | "tooLong"
  | "phone"
  | "passwordMin"
  | "passwordMax"
  | "otp"
  | "mismatch"
  | "province"
  | "ward"
  | "birthDate"

const err = (key: AccountErrorKey) => ({ message: key })

const requiredText = (max: number) =>
  z.string().trim().min(1, err("required")).max(max, err("tooLong"))

const email = (max: number) =>
  z
    .string()
    .trim()
    .min(1, err("required"))
    .max(max, err("tooLong"))
    .pipe(z.email(err("email")))

const phone = (pattern: RegExp) =>
  z.string().trim().min(1, err("required")).regex(pattern, err("phone"))

const password = (min: number, max: number) =>
  z
    .string()
    .min(1, err("required"))
    .min(min, err("passwordMin"))
    .max(max, err("passwordMax"))

/** Đăng nhập: API chỉ nhận email (Figma ghi "Email hoặc số điện thoại"). */
export const loginFormSchema = z.object({
  email: email(shop.buyerAccountRegisterBuyerBodyEmailMax),
  password: z.string().min(1, err("required")),
})
export type LoginFormValues = z.infer<typeof loginFormSchema>

export const registerFormSchema = z
  .object({
    email: email(shop.buyerAccountRegisterBuyerBodyEmailMax),
    phone: phone(shop.buyerAccountRegisterBuyerBodyPhoneRegExp),
    password: password(
      shop.buyerAccountRegisterBuyerBodyPasswordMin,
      shop.buyerAccountRegisterBuyerBodyPasswordMax
    ),
    confirmPassword: z.string().min(1, err("required")),
  })
  .refine((value) => value.password === value.confirmPassword, {
    ...err("mismatch"),
    path: ["confirmPassword"],
  })
export type RegisterFormValues = z.input<typeof registerFormSchema>

/** Người mua và người bán dùng chung hình dạng request đăng ký. */
export function toRegisterRequest(
  values: RegisterFormValues
): BuyerAccountRegisterInput {
  return {
    email: values.email.trim(),
    phone: values.phone.trim(),
    password: values.password,
  }
}

export const recoveryFormSchema = z.object({
  email: email(shop.buyerAccountResetPasswordBodyEmailMax),
})
export type RecoveryFormValues = z.input<typeof recoveryFormSchema>

export function toRecoveryRequest(
  values: RecoveryFormValues
): BuyerAccountRecoveryInput {
  return { email: values.email.trim() }
}

export const resetFormSchema = z
  .object({
    email: email(shop.buyerAccountResetPasswordBodyEmailMax),
    otp: z
      .string()
      .trim()
      .min(1, err("required"))
      .regex(shop.buyerAccountResetPasswordBodyOtpRegExp, err("otp")),
    newPassword: password(
      shop.buyerAccountResetPasswordBodyNewPasswordMin,
      shop.buyerAccountResetPasswordBodyNewPasswordMax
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
): BuyerAccountResetInput {
  return {
    email: values.email.trim(),
    otp: values.otp.trim(),
    newPassword: values.newPassword,
    confirmPassword: values.confirmPassword,
  }
}

/** Giới tính lấy từ hợp đồng sinh từ TypeSpec: Nam, Nu, Khac. */
export const GENDERS =
  shop.BuyerProfileGetProfileResponse.shape.gender.unwrap().options
export type Gender = (typeof GENDERS)[number]

/** Ngày sinh sớm nhất API nhận (YYYY-MM-DD). */
export const BIRTH_DATE_MIN = "1900-01-01"

/** Ngày hiện tại theo giờ Việt Nam dạng YYYY-MM-DD, cùng mốc với API. */
export function vietnamToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(now)
}

/** Ngày sinh trong form: rỗng (chưa khai báo) hoặc ngày hợp lệ trước hôm nay. */
export const birthDateField = z
  .string()
  .refine(
    (value) =>
      value === "" ||
      (z.iso.date().safeParse(value).success &&
        value >= BIRTH_DATE_MIN &&
        value < vietnamToday()),
    err("birthDate")
  )

/** Giới tính trong form: rỗng (chưa chọn) hoặc một giá trị hợp đồng. */
export const genderField = z.union([z.literal(""), z.enum(GENDERS)])

export const profileFormSchema = z.object({
  name: requiredText(shop.buyerProfileUpdateProfileBodyNameMax),
  birthDate: birthDateField,
  gender: genderField,
})
export type ProfileFormValues = z.input<typeof profileFormSchema>

export function toProfileRequest(
  values: ProfileFormValues
): BuyerAccountProfileUpdate {
  return {
    name: values.name.trim(),
    birthDate: values.birthDate || null,
    gender: values.gender || null,
  }
}

export const changePasswordFormSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, err("required"))
      .max(
        shop.buyerProfileChangePasswordBodyCurrentPasswordMax,
        err("passwordMax")
      ),
    newPassword: password(
      shop.buyerProfileChangePasswordBodyNewPasswordMin,
      shop.buyerProfileChangePasswordBodyNewPasswordMax
    ),
    confirmPassword: z.string().min(1, err("required")),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    ...err("mismatch"),
    path: ["confirmPassword"],
  })
export type ChangePasswordFormValues = z.input<typeof changePasswordFormSchema>

export function toChangePasswordRequest(
  values: ChangePasswordFormValues
): BuyerAccountPasswordChange {
  return {
    currentPassword: values.currentPassword,
    newPassword: values.newPassword,
    confirmPassword: values.confirmPassword,
  }
}

export const addressTypes = ["NhaRieng", "VanPhong"] as const

export const addressFormSchema = z.object({
  recipientName: requiredText(
    shop.buyerProfileCreateAddressBodyRecipientNameMax
  ),
  phone: phone(shop.buyerProfileCreateAddressBodyPhoneRegExp),
  provinceCode: z
    .string()
    .regex(
      shop.buyerProfileCreateAddressBodyProvinceCodeRegExp,
      err("province")
    ),
  wardCode: z
    .string()
    .regex(shop.buyerProfileCreateAddressBodyWardCodeRegExp, err("ward")),
  detail: requiredText(shop.buyerProfileCreateAddressBodyDetailMax),
  type: z.enum(addressTypes),
  makeDefault: z.boolean(),
})
export type AddressFormValues = z.input<typeof addressFormSchema>

export const emptyAddressForm: AddressFormValues = {
  recipientName: "",
  phone: "",
  provinceCode: "",
  wardCode: "",
  detail: "",
  type: "NhaRieng",
  makeDefault: false,
}

export function toAddressRequest(
  values: AddressFormValues
): BuyerAccountAddressInput {
  return {
    recipientName: values.recipientName.trim(),
    phone: values.phone.trim(),
    provinceCode: values.provinceCode,
    wardCode: values.wardCode,
    detail: values.detail.trim(),
    type: values.type,
  }
}

/** Đưa địa chỉ đã lưu về giá trị form; trường thiếu dùng giá trị rỗng. */
export function addressToFormValues(
  address: BuyerAccountAddress
): AddressFormValues {
  return {
    recipientName: address.recipientName,
    phone: address.phone,
    provinceCode: address.provinceCode ?? "",
    wardCode: address.wardCode ?? "",
    detail: address.detail ?? "",
    type: address.type === "VanPhong" ? "VanPhong" : "NhaRieng",
    makeDefault: address.isDefault,
  }
}
