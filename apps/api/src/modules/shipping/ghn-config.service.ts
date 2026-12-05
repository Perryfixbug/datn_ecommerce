import { Injectable } from "@nestjs/common"
import { ConfigService } from "@nestjs/config"

export type GhnConfig = {
  /** Gốc API, vd. https://dev-online-gateway.ghn.vn (môi trường thử). */
  baseUrl: string
  token: string
  /** Shop GHN của tài khoản sàn, gửi trong header ShopId. */
  shopId: number
}

const STAGING_URL = "https://dev-online-gateway.ghn.vn"

/**
 * Cấu hình GHN đọc từ GHN_TOKEN, GHN_SHOP_ID và GHN_API_URL (mặc định môi
 * trường thử). Thiếu token hoặc shop thì trả null: API vẫn chạy, nhưng báo giá
 * checkout và tạo shop GHN trả 503 SHIPPING_UNAVAILABLE.
 */
@Injectable()
export class GhnConfigService {
  constructor(private readonly config: ConfigService) {}

  get(): GhnConfig | null {
    const token = this.config.get<string>("GHN_TOKEN")?.trim()
    const shopId = Number(this.config.get<string>("GHN_SHOP_ID")?.trim())
    const baseUrl =
      this.config.get<string>("GHN_API_URL")?.trim().replace(/\/+$/, "") ||
      STAGING_URL
    if (!token || !Number.isSafeInteger(shopId) || shopId <= 0) return null
    return { baseUrl, token, shopId }
  }
}
