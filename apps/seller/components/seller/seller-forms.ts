import * as shop from "@shared/api-contract/shop"
import type {
  SellerProfileChangePasswordMutationBody,
  SellerProfileUpdateProfileMutationBody,
  SellerStoresGetAppearanceQueryResult,
  SellerStoresGetStoreQueryResult,
  SellerStoresUpdateStoreMutationBody,
} from "@shared/api-client/shop"
import { z } from "zod"

import { parseUrlLines } from "./seller-helpers"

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

export const storeInfoFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, err("required"))
    .max(shop.sellerStoresUpdateStoreBodyNameMax, err("tooLong")),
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
    name: store.name,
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
    name: values.name.trim(),
    description: description || null,
    imageUrl: imageUrl || null,
  }
}

export const profileFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, err("required"))
    .max(shop.sellerProfileUpdateProfileBodyNameMax, err("tooLong")),
})
export type ProfileFormValues = z.input<typeof profileFormSchema>

export function toProfileUpdateRequest(
  values: ProfileFormValues
): SellerProfileUpdateProfileMutationBody {
  return { name: values.name.trim() }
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
  bannerText: string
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
    bannerText: banners.join("\n"),
    showFeatured: featured.length > 0,
    featuredProductIds: [...featured],
  }
}

export type DeviceDraftResult =
  | { ok: true; value: SellerDeviceAppearance }
  | {
      ok: false
      field: "coverImageUrl" | "bannerText"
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
  const bannerUrls = draft.showBanner ? parseUrlLines(draft.bannerText) : []
  if (bannerUrls.length > MAX_BANNERS)
    return { ok: false, field: "bannerText", error: "tooMany" }
  if (bannerUrls.some((url) => !isMediaUrl(url)))
    return { ok: false, field: "bannerText", error: "url" }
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
