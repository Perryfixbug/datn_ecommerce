import type { z } from "zod"
import type {
  ShopUploadsCreateUploadSignatureBody,
  ShopUploadsCreateUploadSignatureResponse,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import type { UploadsCreateUploadSignatureBody } from "../../../../../packages/api-contract/src/generated/admin.js"
import {
  type CloudinaryConfig,
  MAX_UPLOAD_BYTES,
  signUploadParams,
} from "../../common/cloudinary-url.js"

export type ShopUploadPurpose = z.infer<
  typeof ShopUploadsCreateUploadSignatureBody
>["purpose"]
type AdminUploadPurpose = z.infer<
  typeof UploadsCreateUploadSignatureBody
>["purpose"]
export type UploadPurpose = ShopUploadPurpose | AdminUploadPurpose
/** Cùng mô hình Common.UploadSignature cho shop và admin. */
export type UploadSignature = z.infer<
  typeof ShopUploadsCreateUploadSignatureResponse
>

const image = {
  resourceType: "image",
  allowedFormats: ["jpg", "jpeg", "png", "webp"],
  maxBytes: MAX_UPLOAD_BYTES.image,
} as const
const video = {
  resourceType: "video",
  allowedFormats: ["mp4", "webm"],
  maxBytes: MAX_UPLOAD_BYTES.video,
} as const

/** Mục đích shop mà từng vai trò được dùng; vai trò khác (nhân viên) không có. */
const shopPurposesByRole: Record<string, readonly ShopUploadPurpose[]> = {
  NguoiBan: [
    "store-image",
    "store-banner",
    "product-image",
    "variant-image",
    "video",
    "video-cover",
    "identity",
    "evidence",
  ],
  NguoiMua: ["evidence", "review-image", "avatar"],
}

/** Quyền tải lên theo vai trò người dùng shop. */
export function canUseShopPurpose(role: string, purpose: ShopUploadPurpose) {
  return shopPurposesByRole[role]?.includes(purpose) ?? false
}

/**
 * Tham số ký cho một lần tải lên: public_id đầy đủ (gồm thư mục), định dạng cho
 * phép và type (authenticated cho CCCD để ảnh không xem được công khai). Không
 * dùng tham số folder để public_id giống nhau ở chế độ thư mục cố định lẫn động.
 */
export function buildUploadSignature(
  config: CloudinaryConfig,
  purpose: UploadPurpose,
  publicId: string,
  now: Date
): UploadSignature {
  const kind = purpose === "video" ? video : image
  const deliveryType = purpose === "identity" ? "authenticated" : "upload"
  const timestamp = Math.floor(now.getTime() / 1000)
  const allowedFormats = [...kind.allowedFormats]
  const { notificationUrl } = config
  // notification_url nằm trong chữ ký nên client không bỏ được lời báo về máy
  // chủ; máy chủ dùng lời báo đó để xóa tệp vượt maxBytes.
  const signature = signUploadParams(
    {
      allowed_formats: allowedFormats.join(","),
      ...(notificationUrl ? { notification_url: notificationUrl } : {}),
      public_id: publicId,
      timestamp,
      type: deliveryType,
    },
    config.apiSecret
  )
  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${config.cloudName}/${kind.resourceType}/upload`,
    cloudName: config.cloudName,
    apiKey: config.apiKey,
    timestamp,
    signature,
    publicId,
    resourceType: kind.resourceType,
    deliveryType,
    allowedFormats,
    maxBytes: kind.maxBytes,
    ...(notificationUrl ? { notificationUrl } : {}),
  }
}
