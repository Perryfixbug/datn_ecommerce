import type { ShopUploadsCreateUploadSignatureMutationResult } from "@shared/api-client/shop"
import type { UploadSignature } from "@shared/ui/lib/media-upload"

/**
 * Ánh xạ chữ ký API trả về sang kiểu `UploadSignature` của component dùng
 * chung, chỉ giữ các trường cần gửi Cloudinary.
 */
export function toUploadSignature(
  data: ShopUploadsCreateUploadSignatureMutationResult
): UploadSignature {
  return {
    uploadUrl: data.uploadUrl,
    cloudName: data.cloudName,
    apiKey: data.apiKey,
    timestamp: data.timestamp,
    signature: data.signature,
    publicId: data.publicId,
    resourceType: data.resourceType,
    deliveryType: data.deliveryType,
    allowedFormats: data.allowedFormats,
    maxBytes: data.maxBytes,
    notificationUrl: data.notificationUrl,
  }
}
