import type { UploadsCreateUploadSignatureMutationResult } from "@shared/api-client/admin"
import type { UploadSignature } from "@shared/ui/lib/media-upload"

/** Giới hạn độ dài trường `name` khi xin chữ ký (theo hợp đồng admin upload). */
const NAME_MAX = 60

/**
 * Nhãn đặt tên tệp từ tiêu đề banner: gộp khoảng trắng, cắt tối đa 60 ký tự;
 * tiêu đề rỗng trả `undefined` để API dùng tên mặc định. API tự chuyển sang
 * chữ thường không dấu.
 */
export function signatureName(title: string) {
  const name = title.trim().replace(/\s+/g, " ").slice(0, NAME_MAX).trim()
  return name || undefined
}

/** Ánh xạ chữ ký API trả về sang kiểu `UploadSignature` của component chung. */
export function toUploadSignature(
  data: UploadsCreateUploadSignatureMutationResult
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
