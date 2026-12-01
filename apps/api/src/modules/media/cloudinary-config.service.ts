import { Injectable } from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import type { CloudinaryConfig } from "../../common/cloudinary-url.js"

/**
 * Cấu hình Cloudinary đọc từ CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY và
 * CLOUDINARY_API_SECRET. Thiếu biến nào thì trả null: API vẫn chạy, endpoint ký
 * tải lên trả 503 UPLOAD_UNAVAILABLE và URL ảnh CCCD được trả nguyên văn.
 */
@Injectable()
export class CloudinaryConfigService {
  constructor(private readonly config: ConfigService) {}

  get(): CloudinaryConfig | null {
    const cloudName = this.config.get<string>("CLOUDINARY_CLOUD_NAME")?.trim()
    const apiKey = this.config.get<string>("CLOUDINARY_API_KEY")?.trim()
    const apiSecret = this.config.get<string>("CLOUDINARY_API_SECRET")?.trim()
    if (!cloudName || !apiKey || !apiSecret) return null
    return { cloudName, apiKey, apiSecret }
  }
}
