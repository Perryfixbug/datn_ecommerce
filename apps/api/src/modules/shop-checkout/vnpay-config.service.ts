import { Injectable } from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import type { VnpayConfig } from "./vnpay.js"

/**
 * Cấu hình VNPay sandbox đọc từ biến môi trường VNPAY_TMN_CODE, VNPAY_HASH_SECRET,
 * VNPAY_PAYMENT_URL và VNPAY_RETURN_URL. Thiếu biến nào thì báo giá không có QR.
 */
@Injectable()
export class VnpayConfigService {
  constructor(private readonly config: ConfigService) {}

  get(): VnpayConfig | null {
    const tmnCode = this.config.get<string>("VNPAY_TMN_CODE")
    const hashSecret = this.config.get<string>("VNPAY_HASH_SECRET")
    const paymentUrl = this.config.get<string>("VNPAY_PAYMENT_URL")
    const returnUrl = this.config.get<string>("VNPAY_RETURN_URL")
    if (!tmnCode || !hashSecret || !paymentUrl || !returnUrl) return null
    return { tmnCode, hashSecret, paymentUrl, returnUrl }
  }
}
