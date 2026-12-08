import * as shop from "@shared/api-contract/shop"
import type {
  SellerOwnerProfileGetOwnerProfileQueryResult,
  SellerOwnerProfileUpdateOwnerProfileMutationBody,
  SellerProfileChangePasswordMutationBody,
  SellerProfileUpdateProfileMutationBody,
  SellerStoresGetAppearanceQueryResult,
  SellerStoresCreateMutationBody,
  SellerStoresGetStoreQueryResult,
  SellerStoresRequestInfoChangeMutationBody,
  SellerStoresUpdateStoreMutationBody,
} from "@shared/api-client/shop"
import { z } from "zod"

// Schema form của kênh người bán. Giới hạn và regex lấy từ hằng số được sinh
// trong `@shared/api-contract` để không lặp lại nguồn hợp đồng HTTP; thông báo
// lỗi là khóa i18n trong `seller.errors`.

export type SellerFormErrorKey =
  | "required"
  | "tooLong"
  | "url"
  | "passwordMin"
  | "passwordMax"
  | "mismatch"
  | "tooMany"
  | "phone"
  | "taxCode"
  | "idNumber"
  | "birthDate"

const err = (key: SellerFormErrorKey) => ({ message: key })

export type SellerStoreDetails = SellerStoresGetStoreQueryResult
export type SellerStoreAppearance = SellerStoresGetAppearanceQueryResult
export type SellerDeviceAppearance = SellerStoreAppearance["desktop"]

const mediaUrl = z
  .string()
  .trim()
  .max(shop.sellerStoresUpdateStoreBodyImageUrlOneMax, err("tooLong"))
  .refine(
    (value) =>
      !value || shop.sellerStoresUpdateStoreBodyImageUrlOneRegExp.test(value),
    err("url")
  )

// Tên, SĐT và địa chỉ đổi qua yêu cầu riêng (`storeInfoChangeFormSchema`);
// form này chỉ lưu ngay mô tả và ảnh đại diện.
export const storeInfoFormSchema = z.object({
  description: z
    .string()
    .max(shop.sellerStoresUpdateStoreBodyDescriptionMax, err("tooLong")),
  imageUrl: mediaUrl,
})
export type StoreInfoFormValues = z.input<typeof storeInfoFormSchema>

export function toStoreInfoFormValues(
  store: SellerStoreDetails
): StoreInfoFormValues {
  return {
    description: store.description ?? "",
    imageUrl: store.imageUrl ?? "",
  }
}

/** Chuỗi rỗng được gửi là null để xóa mô tả/ảnh theo hợp đồng nullable. */
export function toStoreUpdateRequest(
  values: StoreInfoFormValues
): SellerStoresUpdateStoreMutationBody {
  const description = values.description.trim()
  const imageUrl = values.imageUrl.trim()
  return {
    description: description || null,
    imageUrl: imageUrl || null,
  }
}

/**
 * Yêu cầu đổi tên, SĐT, địa chỉ lấy hàng. Cửa hàng đã xác minh cần sàn duyệt;
 * cửa hàng chưa xác minh được áp dụng ngay.
 */
export const storeInfoChangeFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, err("required"))
    .max(shop.sellerStoresRequestInfoChangeBodyNameMax, err("tooLong")),
  phone: z
    .string()
    .trim()
    .min(1, err("required"))
    .regex(shop.sellerStoresRequestInfoChangeBodyPhoneRegExp, err("phone")),
  provinceCode: z.string().min(1, err("required")),
  wardCode: z.string().min(1, err("required")),
  detail: z
    .string()
    .trim()
    .min(1, err("required"))
    .max(
      shop.sellerStoresRequestInfoChangeBodyAddressDetailMax,
      err("tooLong")
    ),
})
export type StoreInfoChangeFormValues = z.input<
  typeof storeInfoChangeFormSchema
>

/** Mã tỉnh/phường do màn hình tra từ tên trong danh sách địa giới; "" khi chưa tra được. */
export function toStoreInfoChangeFormValues(
  store: SellerStoreDetails,
  codes: { provinceCode: string; wardCode: string }
): StoreInfoChangeFormValues {
  return {
    name: store.name,
    phone: store.phone,
    provinceCode: codes.provinceCode,
    wardCode: codes.wardCode,
    detail: store.address,
  }
}

/**
 * Chỉ gửi trường khác giá trị ban đầu; địa chỉ gửi đủ ba phần khi một phần đổi.
 * Trả null khi không có gì thay đổi.
 */
export function toStoreInfoChangeRequest(
  values: StoreInfoChangeFormValues,
  initial: StoreInfoChangeFormValues
): SellerStoresRequestInfoChangeMutationBody | null {
  const body: SellerStoresRequestInfoChangeMutationBody = {}
  const name = values.name.trim()
  const phone = values.phone.trim()
  const detail = values.detail.trim()
  if (name !== initial.name.trim()) body.name = name
  if (phone !== initial.phone.trim()) body.phone = phone
  if (
    values.provinceCode !== initial.provinceCode ||
    values.wardCode !== initial.wardCode ||
    detail !== initial.detail.trim()
  )
    body.address = {
      provinceCode: values.provinceCode,
      wardCode: values.wardCode,
      detail,
    }
  return Object.keys(body).length > 0 ? body : null
}

/** Giới tính lấy từ hợp đồng sinh từ TypeSpec: Nam, Nu, Khac. */
export const GENDERS =
  shop.SellerProfileGetProfileResponse.shape.gender.unwrap().options

/** Ngày sinh sớm nhất API nhận (YYYY-MM-DD). */
export const BIRTH_DATE_MIN = "1900-01-01"

/** Ngày hiện tại theo giờ Việt Nam dạng YYYY-MM-DD, cùng mốc với API. */
export function vietnamToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(now)
}

/** Ngày sinh muộn nhất được chọn: hôm qua theo giờ Việt Nam. */
export function latestBirthDate(now = new Date()) {
  const value = new Date(`${vietnamToday(now)}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() - 1)
  return value.toISOString().slice(0, 10)
}

export const profileFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, err("required"))
    .max(shop.sellerProfileUpdateProfileBodyNameMax, err("tooLong")),
  birthDate: z
    .string()
    .refine(
      (value) =>
        value === "" ||
        (z.iso.date().safeParse(value).success &&
          value >= BIRTH_DATE_MIN &&
          value < vietnamToday()),
      err("birthDate")
    ),
  gender: z.union([z.literal(""), z.enum(GENDERS)]),
})
export type ProfileFormValues = z.input<typeof profileFormSchema>

export function toProfileUpdateRequest(
  values: ProfileFormValues
): SellerProfileUpdateProfileMutationBody {
  return {
    name: values.name.trim(),
    birthDate: values.birthDate || null,
    gender: values.gender || null,
  }
}

const newPassword = z
  .string()
  .min(1, err("required"))
  .min(shop.sellerProfileChangePasswordBodyNewPasswordMin, err("passwordMin"))
  .max(shop.sellerProfileChangePasswordBodyNewPasswordMax, err("passwordMax"))

export const passwordFormSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, err("required"))
      .max(
        shop.sellerProfileChangePasswordBodyCurrentPasswordMax,
        err("passwordMax")
      ),
    newPassword,
    confirmPassword: z.string().min(1, err("required")),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    ...err("mismatch"),
    path: ["confirmPassword"],
  })
export type PasswordFormValues = z.input<typeof passwordFormSchema>

export function toPasswordChangeRequest(
  values: PasswordFormValues
): SellerProfileChangePasswordMutationBody {
  return { ...values }
}

// Mẫu bìa theo Figma; hợp đồng chỉ ràng buộc ký tự nên frontend chốt hai giá trị này.
export const COVER_TEMPLATES = ["minimal", "wide"] as const
type CoverTemplate = (typeof COVER_TEMPLATES)[number]
export const MAX_BANNERS =
  shop.sellerStoresUpdateAppearanceBodyDesktopBannerUrlsMax
export const MAX_FEATURED =
  shop.sellerStoresUpdateAppearanceBodyDesktopFeaturedProductIdsMax
export const MAX_STORE_CATEGORIES =
  shop.sellerStoresUpdateCategoriesBodyCategoryIdsMax

/** Trạng thái chỉnh sửa giao diện của một thiết bị (máy tính hoặc điện thoại). */
export interface DeviceDraft {
  coverTemplate: CoverTemplate
  coverImageUrl: string
  showBanner: boolean
  /** URL ảnh banner đã tải lên, theo thứ tự hiển thị. */
  bannerUrls: string[]
  showFeatured: boolean
  featuredProductIds: string[]
}

export function toDeviceDraft(device: SellerDeviceAppearance): DeviceDraft {
  const banners = device.bannerUrls ?? []
  const featured = device.featuredProductIds ?? []
  return {
    coverTemplate: device.coverTemplate === "wide" ? "wide" : "minimal",
    coverImageUrl: device.coverImageUrl ?? "",
    showBanner: banners.length > 0,
    bannerUrls: [...banners],
    showFeatured: featured.length > 0,
    featuredProductIds: [...featured],
  }
}

export type DeviceDraftResult =
  | { ok: true; value: SellerDeviceAppearance }
  | {
      ok: false
      field: "coverImageUrl" | "bannerUrls"
      error: SellerFormErrorKey
    }

function isMediaUrl(value: string) {
  return (
    value.length <=
      shop.sellerStoresUpdateAppearanceBodyDesktopBannerUrlsItemMax &&
    shop.sellerStoresUpdateAppearanceBodyDesktopBannerUrlsItemRegExp.test(value)
  )
}

/** Kiểm tra bản nháp và chuyển sang request; khối bị tắt gửi danh sách rỗng. */
export function toDeviceAppearance(draft: DeviceDraft): DeviceDraftResult {
  const coverImageUrl = draft.coverImageUrl.trim()
  if (coverImageUrl && !isMediaUrl(coverImageUrl))
    return { ok: false, field: "coverImageUrl", error: "url" }
  const bannerUrls = draft.showBanner
    ? draft.bannerUrls.map((url) => url.trim()).filter(Boolean)
    : []
  if (bannerUrls.length > MAX_BANNERS)
    return { ok: false, field: "bannerUrls", error: "tooMany" }
  if (bannerUrls.some((url) => !isMediaUrl(url)))
    return { ok: false, field: "bannerUrls", error: "url" }
  return {
    ok: true,
    value: {
      coverTemplate: draft.coverTemplate,
      coverImageUrl: coverImageUrl || null,
      bannerUrls,
      featuredProductIds: draft.showFeatured
        ? draft.featuredProductIds.slice(0, MAX_FEATURED)
        : [],
    },
  }
}

// Đăng ký cửa hàng (S-003) và hồ sơ chủ cửa hàng (thuế, CCCD hai mặt).
// Ràng buộc liên trường của hồ sơ chủ theo mô tả hợp đồng: companyName bắt
// buộc với DoanhNghiep, taxCode bắt buộc trừ CaNhan.

export const OWNER_TAX_TYPES = ["CaNhan", "HoKinhDoanh", "DoanhNghiep"] as const
type OwnerTaxType = (typeof OWNER_TAX_TYPES)[number]
export type SellerOwnerProfile = SellerOwnerProfileGetOwnerProfileQueryResult

/** Hồ sơ chủ dạng chuỗi trong form; chuyển sang request ở `toOwnerProfileRequest`. */
export interface OwnerFormValues {
  taxType: OwnerTaxType
  companyName: string
  taxCode: string
  idNumber: string
  idFrontUrl: string
  idBackUrl: string
}

export const emptyOwnerForm: OwnerFormValues = {
  taxType: "CaNhan",
  companyName: "",
  taxCode: "",
  idNumber: "",
  idFrontUrl: "",
  idBackUrl: "",
}

/** Điền sẵn hồ sơ đã lưu; số CCCD chỉ có dạng che nên phải nhập lại. */
export function toOwnerFormValues(
  profile: SellerOwnerProfile | undefined
): OwnerFormValues {
  if (!profile) return { ...emptyOwnerForm }
  return {
    taxType: profile.taxType ?? "CaNhan",
    companyName: profile.companyName ?? "",
    taxCode: profile.taxCode ?? "",
    idNumber: "",
    idFrontUrl: profile.idFrontUrl ?? "",
    idBackUrl: profile.idBackUrl ?? "",
  }
}

const ownerFieldSchema = z.object({
  taxType: z.enum(OWNER_TAX_TYPES),
  companyName: z.string(),
  taxCode: z.string(),
  idNumber: z.string(),
  idFrontUrl: z.string(),
  idBackUrl: z.string(),
})

type IssueSink = {
  addIssue: (issue: {
    code: "custom"
    message: SellerFormErrorKey
    path: (string | number)[]
  }) => void
}

function requiredMediaUrl(value: string): SellerFormErrorKey | undefined {
  const url = value.trim()
  if (!url) return "required"
  if (url.length > shop.sellerStoresCreateBodyOwnerIdFrontUrlMax)
    return "tooLong"
  if (!shop.sellerStoresCreateBodyOwnerIdFrontUrlRegExp.test(url)) return "url"
  return undefined
}

/** Kiểm tra hồ sơ chủ, gắn lỗi vào `path` (vd. ["owner"]). */
function checkOwner(
  owner: OwnerFormValues,
  ctx: IssueSink,
  path: string[]
): void {
  const add = (field: keyof OwnerFormValues, message: SellerFormErrorKey) =>
    ctx.addIssue({ code: "custom", message, path: [...path, field] })
  const companyName = owner.companyName.trim()
  if (owner.taxType === "DoanhNghiep" && !companyName)
    add("companyName", "required")
  else if (companyName.length > shop.sellerStoresCreateBodyOwnerCompanyNameMax)
    add("companyName", "tooLong")
  const taxCode = owner.taxCode.trim()
  if (owner.taxType !== "CaNhan" && !taxCode) add("taxCode", "required")
  else if (
    taxCode &&
    !shop.sellerStoresCreateBodyOwnerTaxCodeOneRegExp.test(taxCode)
  )
    add("taxCode", "taxCode")
  const idNumber = owner.idNumber.trim()
  if (!idNumber) add("idNumber", "required")
  else if (!shop.sellerStoresCreateBodyOwnerIdNumberRegExp.test(idNumber))
    add("idNumber", "idNumber")
  const front = requiredMediaUrl(owner.idFrontUrl)
  if (front) add("idFrontUrl", front)
  const back = requiredMediaUrl(owner.idBackUrl)
  if (back) add("idBackUrl", back)
}

export const ownerProfileFormSchema = z
  .object({ owner: ownerFieldSchema })
  .superRefine((value, ctx) => checkOwner(value.owner, ctx, ["owner"]))
export type OwnerProfileFormValues = z.input<typeof ownerProfileFormSchema>

/** Chuỗi rỗng gửi null; người nộp thuế cá nhân không có tên doanh nghiệp. */
export function toOwnerProfileRequest(
  owner: OwnerFormValues
): SellerOwnerProfileUpdateOwnerProfileMutationBody {
  const companyName = owner.companyName.trim()
  const taxCode = owner.taxCode.trim()
  return {
    taxType: owner.taxType,
    companyName: owner.taxType === "CaNhan" ? null : companyName || null,
    taxCode: taxCode || null,
    idNumber: owner.idNumber.trim(),
    idFrontUrl: owner.idFrontUrl.trim(),
    idBackUrl: owner.idBackUrl.trim(),
  }
}

export const storeRegistrationFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, err("required"))
      .max(shop.sellerStoresCreateBodyStoreNameMax, err("tooLong")),
    description: z
      .string()
      .max(shop.sellerStoresCreateBodyStoreDescriptionMax, err("tooLong")),
    imageUrl: z
      .string()
      .trim()
      .max(shop.sellerStoresCreateBodyStoreImageUrlOneMax, err("tooLong"))
      .refine(
        (value) =>
          !value ||
          shop.sellerStoresCreateBodyStoreImageUrlOneRegExp.test(value),
        err("url")
      ),
    phone: z
      .string()
      .trim()
      .min(1, err("required"))
      .regex(shop.sellerStoresCreateBodyStorePhoneRegExp, err("phone")),
    provinceCode: z.string().min(1, err("required")),
    wardCode: z.string().min(1, err("required")),
    detail: z
      .string()
      .trim()
      .min(1, err("required"))
      .max(shop.sellerStoresCreateBodyStoreAddressDetailMax, err("tooLong")),
    /** true khi gửi kèm hồ sơ chủ (chưa lưu hoặc người bán chọn cập nhật). */
    withOwner: z.boolean(),
    owner: ownerFieldSchema,
  })
  .superRefine((value, ctx) => {
    if (value.withOwner) checkOwner(value.owner, ctx, ["owner"])
  })
export type StoreRegistrationFormValues = z.input<
  typeof storeRegistrationFormSchema
>

export const emptyStoreRegistrationForm: StoreRegistrationFormValues = {
  name: "",
  description: "",
  imageUrl: "",
  phone: "",
  provinceCode: "",
  wardCode: "",
  detail: "",
  withOwner: false,
  owner: { ...emptyOwnerForm },
}

/** Không gửi `owner` khi dùng hồ sơ chủ đã lưu. */
export function toStoreRegistrationRequest(
  values: StoreRegistrationFormValues
): SellerStoresCreateMutationBody {
  const description = values.description.trim()
  const imageUrl = values.imageUrl.trim()
  return {
    store: {
      name: values.name.trim(),
      description: description || null,
      imageUrl: imageUrl || null,
      phone: values.phone.trim(),
      address: {
        provinceCode: values.provinceCode,
        wardCode: values.wardCode,
        detail: values.detail.trim(),
      },
    },
    ...(values.withOwner ? { owner: toOwnerProfileRequest(values.owner) } : {}),
  }
}
