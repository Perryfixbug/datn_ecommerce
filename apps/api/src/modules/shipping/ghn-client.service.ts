import { Inject, Injectable, Logger } from "@nestjs/common"
import { GhnConfigService, type GhnConfig } from "./ghn-config.service.js"
import { shippingUnavailable } from "./shipping-errors.js"

/** Hàm fetch tối thiểu dùng gọi GHN; tiêm được để kiểm thử không ra mạng. */
export type GhnFetch = (
  url: string,
  init: {
    method: "GET" | "POST"
    headers: Record<string, string>
    body?: string
    signal?: AbortSignal
  }
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>

export const GHN_FETCH = Symbol("GHN_FETCH")

const TIMEOUT_MS = 8_000

export type GhnProvinceV3 = {
  _id: number
  name: string
  extension_names?: string[] | null
}
export type GhnWardV3 = GhnProvinceV3
/** Địa chỉ mới (2 cấp) cho API tính phí: `_id` xã GHN v3 + địa chỉ đầy đủ. */
type GhnNewAddress = { wardId: number; address: string }

type GhnFeeItem = {
  name: string
  quantity: number
  weight: number
  length: number
  width: number
  height: number
}

export type GhnFeeInput = {
  from: GhnNewAddress
  to: GhnNewAddress
  serviceTypeId: 2 | 5
  weight: number
  length: number
  width: number
  height: number
  insuranceValue: number
  items?: GhnFeeItem[]
}

type Envelope = { code?: number; message?: string; data?: unknown }

/**
 * Gọi API GHN (Shiip public API) để tính phí giao: danh mục địa giới mới và
 * phí. Không ghi log token. Mọi lỗi (thiếu cấu hình, mạng, GHN từ chối) →
 * 503 SHIPPING_UNAVAILABLE để checkout báo người mua thử lại.
 */
@Injectable()
export class GhnClientService {
  private readonly logger = new Logger(GhnClientService.name)

  constructor(
    private readonly config: GhnConfigService,
    @Inject(GHN_FETCH) private readonly fetcher: GhnFetch
  ) {}

  provincesV3() {
    return this.get<GhnProvinceV3[]>(
      "/shiip/public-api/v3/master-data/province/all"
    )
  }

  wardsV3(provinceId: number) {
    return this.get<GhnWardV3[]>(
      `/shiip/public-api/v3/master-data/ward/all-by-province-id?province_id=${provinceId}`
    )
  }

  /** Phí giao (VND) theo địa chỉ mới 2 cấp. */
  async fee(input: GhnFeeInput) {
    const data = await this.post<{ total?: number }>(
      "/shiip/public-api/v2/shipping-order/fee",
      {
        service_type_id: input.serviceTypeId,
        is_new_from_address: true,
        from_ward_id_v2: input.from.wardId,
        from_address_v2: input.from.address,
        is_new_to_address: true,
        to_ward_id_v2: input.to.wardId,
        to_address_v2: input.to.address,
        weight: input.weight,
        length: input.length,
        width: input.width,
        height: input.height,
        insurance_value: input.insuranceValue,
        ...(input.items ? { items: input.items } : {}),
      }
    )
    if (typeof data?.total !== "number" || !Number.isFinite(data.total))
      throw shippingUnavailable()
    return data.total
  }

  private get<T>(path: string) {
    return this.request<T>("GET", path)
  }

  private post<T>(path: string, body: unknown) {
    return this.request<T>("POST", path, body)
  }

  private async request<T>(
    method: "GET" | "POST",
    path: string,
    body?: unknown
  ): Promise<T | undefined> {
    const config = this.requireConfig()
    let response: Awaited<ReturnType<GhnFetch>>
    try {
      response = await this.fetcher(config.baseUrl + path, {
        method,
        headers: {
          Token: config.token,
          ShopId: String(config.shopId),
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
    } catch (error) {
      this.logger.warn(
        `GHN ${method} ${pathOnly(path)} lỗi mạng: ${String(error)}`
      )
      throw shippingUnavailable()
    }
    const envelope = (await response.json().catch(() => ({}))) as Envelope
    if (response.ok && (envelope.code === undefined || envelope.code === 200))
      return envelope.data as T | undefined
    this.logger.warn(
      `GHN ${method} ${pathOnly(path)} trả ${response.status}: ${envelope.message ?? ""}`
    )
    // GHN từ chối dữ liệu (vd. WARD_IS_INVALID) cũng là "chưa tính được phí".
    throw shippingUnavailable(
      response.status >= 400 && response.status < 500 && envelope.message
        ? `Chưa tính được phí vận chuyển: ${envelope.message}`
        : undefined
    )
  }

  private requireConfig(): GhnConfig {
    const config = this.config.get()
    if (!config) throw shippingUnavailable("Máy chủ chưa cấu hình kết nối GHN")
    return config
  }
}

/** Đường dẫn không kèm query để log gọn. */
function pathOnly(path: string) {
  return path.split("?")[0]
}
