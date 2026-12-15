import { Injectable } from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import type { CloudinaryConfig } from "../../common/cloudinary-url.js"

/**
 * Cấu hình Cloudinary đọc từ CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY và
 * CLOUDINARY_API_SECRET. Thiếu biến nào thì trả null: API vẫn chạy, endpoint ký
 * tải lên trả 503 UPLOAD_UNAVAILABLE và URL ảnh CCCD được trả nguyên văn.
 * CLOUDINARY_NOTIFICATION_URL (https, tùy chọn) là URL công khai của endpoint
 * nhận thông báo tải lên; vắng thì chữ ký không kèm notification_url.
 */
@Injectable()
export class CloudinaryConfigService {
  constructor(private readonly config: ConfigService) {}

  get(): CloudinaryConfig | null {
    const cloudName = this.config.get<string>("CLOUDINARY_CLOUD_NAME")?.trim()
    const apiKey = this.config.get<string>("CLOUDINARY_API_KEY")?.trim()
    const apiSecret = this.config.get<string>("CLOUDINARY_API_SECRET")?.trim()
    if (!cloudName || !apiKey || !apiSecret) return null
    const notificationUrl = this.config
      .get<string>("CLOUDINARY_NOTIFICATION_URL")
      ?.trim()
    return notificationUrl?.startsWith("https://")
      ? { cloudName, apiKey, apiSecret, notificationUrl }
      : { cloudName, apiKey, apiSecret }
  }
}
