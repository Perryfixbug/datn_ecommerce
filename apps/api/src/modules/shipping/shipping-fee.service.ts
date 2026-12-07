import { Injectable } from "@nestjs/common"
import { GhnClientService, type GhnFeeInput } from "./ghn-client.service.js"
import { GhnLocationsService } from "./ghn-locations.service.js"

/** Địa chỉ 2 cấp theo tên (như lưu trong CuaHang/DiaChi). */
export type ShippingAddress = {
  province: string
  ward: string
  detail: string
}

/** Một dòng hàng: số lượng và thông số đóng gói của biến thể. */
export type ShippingLine = {
  name: string
  quantity: number
  weightGrams: number
  lengthCm: number
  widthCm: number
  heightCm: number
  /** Giá trị dòng (VND) để khai giá bảo hiểm. */
  value: bigint
}

/** Ngưỡng dịch vụ hàng nặng của GHN (service_type_id 5). */
const HEAVY_GRAMS = 20_000
/**
 * Giới hạn khối lượng, mỗi cạnh và khai giá theo API tạo đơn GHN. Người bán
 * được nhập số thật lớn hơn; khi gửi GHN chỉ khai đến mức tối đa này.
 */
const MAX_WEIGHT_GRAMS = 50_000
const MAX_SIDE_CM = 200
const MAX_INSURANCE = 5_000_000
const CACHE_TTL_MS = 30 * 60 * 1000
const CACHE_LIMIT = 500

/** Ghép kiện cho một đơn shop: cộng khối lượng, chồng theo chiều cao. */
export function packageOf(lines: readonly ShippingLine[]) {
  let weight = 0
  let length = 1
  let width = 1
  let height = 0
  let value = 0n
  for (const line of lines) {
    weight += line.weightGrams * line.quantity
    length = Math.max(length, line.lengthCm)
    width = Math.max(width, line.widthCm)
    height += line.heightCm * line.quantity
    value += line.value
  }
  const heavy = weight >= HEAVY_GRAMS
  return {
    serviceTypeId: (heavy ? 5 : 2) as 2 | 5,
    weight: Math.min(MAX_WEIGHT_GRAMS, Math.max(1, weight)),
    length: Math.min(MAX_SIDE_CM, length),
    width: Math.min(MAX_SIDE_CM, width),
    height: Math.min(MAX_SIDE_CM, Math.max(1, height)),
    insuranceValue: Number(
      value > BigInt(MAX_INSURANCE) ? MAX_INSURANCE : value
    ),
    items: heavy
      ? lines.map((line) => ({
          name: line.name.slice(0, 512),
          quantity: line.quantity,
          weight: Math.min(MAX_WEIGHT_GRAMS, line.weightGrams),
          length: Math.min(MAX_SIDE_CM, line.lengthCm),
          width: Math.min(MAX_SIDE_CM, line.widthCm),
          height: Math.min(MAX_SIDE_CM, line.heightCm),
        }))
      : undefined,
  }
}

function fullAddress(address: ShippingAddress) {
  return [address.detail, address.ward, address.province]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(", ")
}

/**
 * Phí giao GHN cho một đơn shop: từ địa chỉ cửa hàng tới địa chỉ nhận (địa chỉ
 * mới 2 cấp), theo kiện ghép từ khối lượng/kích thước biến thể. Kết quả được
 * cache 30 phút để các lần tính lại báo giá (đổi voucher, đặt đơn) không gọi
 * GHN lặp và giữ phí ổn định trong thời hạn báo giá.
 */
@Injectable()
export class ShippingFeeService {
  private readonly cache = new Map<string, { at: number; fee: bigint }>()

  constructor(
    private readonly client: GhnClientService,
    private readonly locations: GhnLocationsService
  ) {}

  async quote(
    from: ShippingAddress,
    to: ShippingAddress,
    lines: readonly ShippingLine[],
    now = Date.now()
  ): Promise<bigint> {
    const pack = packageOf(lines)
    const [fromWardId, toWardId] = await Promise.all([
      this.locations.wardIdV3(from.province, from.ward),
      this.locations.wardIdV3(to.province, to.ward),
    ])
    const input: GhnFeeInput = {
      ...pack,
      from: { wardId: fromWardId, address: fullAddress(from) },
      to: { wardId: toWardId, address: fullAddress(to) },
    }
    const key = JSON.stringify(input)
    const hit = this.cache.get(key)
    if (hit && now - hit.at < CACHE_TTL_MS) return hit.fee
    const fee = BigInt(Math.max(0, Math.round(await this.client.fee(input))))
    if (this.cache.size >= CACHE_LIMIT) {
      const oldest = this.cache.keys().next().value
      if (oldest !== undefined) this.cache.delete(oldest)
    }
    this.cache.set(key, { at: now, fee })
    return fee
  }
}
