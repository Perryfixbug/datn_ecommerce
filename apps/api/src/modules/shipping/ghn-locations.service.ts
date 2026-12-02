import { Injectable } from "@nestjs/common"
import {
  GhnClientService,
  type GhnProvinceV3,
  type GhnWardV3,
} from "./ghn-client.service.js"
import { matchByName } from "./place-names.js"
import { shippingUnavailable } from "./shipping-errors.js"

const DAY_MS = 24 * 60 * 60 * 1000

/** Bộ nhớ đệm đơn giản theo khóa, hết hạn sau `ttl`; lỗi không được giữ lại. */
class TtlCache<T> {
  private readonly entries = new Map<
    string,
    { at: number; value: Promise<T> }
  >()
  constructor(private readonly ttl: number) {}

  get(key: string, load: () => Promise<T>, now = Date.now()) {
    const hit = this.entries.get(key)
    if (hit && now - hit.at < this.ttl) return hit.value
    const value = load()
    this.entries.set(key, { at: now, value })
    value.catch(() => this.entries.delete(key))
    return value
  }
}

const names = (item: { name: string; extension_names?: string[] | null }) => [
  item.name,
  ...(item.extension_names ?? []),
]

/**
 * Danh mục địa giới mới (2 cấp) của GHN, cache trong bộ nhớ 24 giờ, kèm đổi tên
 * tỉnh/xã Anhà (danh mục Cục Thống kê) sang `_id` xã GHN bằng so khớp tên.
 */
@Injectable()
export class GhnLocationsService {
  private readonly cache = new TtlCache<unknown>(DAY_MS)

  constructor(private readonly client: GhnClientService) {}

  private cached<T>(key: string, load: () => Promise<T | undefined>) {
    return this.cache.get(key, async () => (await load()) ?? []) as Promise<T>
  }

  provincesV3() {
    return this.cached<GhnProvinceV3[]>("v3:provinces", () =>
      this.client.provincesV3()
    )
  }

  wardsV3(provinceId: number) {
    return this.cached<GhnWardV3[]>(`v3:wards:${provinceId}`, () =>
      this.client.wardsV3(provinceId)
    )
  }

  /** `_id` xã GHN v3 của địa chỉ Anhà; không khớp → 503 SHIPPING_UNAVAILABLE. */
  async wardIdV3(provinceName: string, wardName: string) {
    const province = matchByName(await this.provincesV3(), provinceName, names)
    if (!province)
      throw shippingUnavailable(`GHN chưa hỗ trợ tỉnh/thành ${provinceName}`)
    const ward = matchByName(await this.wardsV3(province._id), wardName, names)
    if (!ward)
      throw shippingUnavailable(`GHN chưa hỗ trợ ${wardName}, ${provinceName}`)
    return ward._id
  }
}
