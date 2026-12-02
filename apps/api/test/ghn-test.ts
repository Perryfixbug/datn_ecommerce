import type { Provider } from "@nestjs/common"
import {
  GHN_FETCH,
  GhnClientService,
  type GhnFetch,
} from "../src/modules/shipping/ghn-client.service.js"
import { GhnConfigService } from "../src/modules/shipping/ghn-config.service.js"
import { GhnLocationsService } from "../src/modules/shipping/ghn-locations.service.js"
import { ShippingFeeService } from "../src/modules/shipping/shipping-fee.service.js"

const GHN_TEST_SHOP = 885
export const GHN_TEST_BASE = "https://ghn.test"

/** Danh mục GHN giả (địa chỉ mới v3): Hà Nội đủ cho dữ liệu thử. */
const provincesV3 = [
  { _id: 1001, name: "Hà Nội", extension_names: ["Thành phố Hà Nội"] },
  { _id: 1002, name: "Hồ Chí Minh", extension_names: ["TP.HCM"] },
]
const wardsV3: Record<number, { _id: number; name: string }[]> = {
  1001: [
    { _id: 2001, name: "Phường Ba Đình" },
    { _id: 2002, name: "Phường Ngọc Hà" },
    { _id: 2003, name: "Phường Hoàn Kiếm" },
  ],
}
export type GhnCall = {
  method: string
  path: string
  headers: Record<string, string>
  body?: Record<string, unknown>
}

/**
 * GHN giả: ghi lại các lần gọi, trả danh mục cố định và phí `state.fee`.
 * `state.fail` = mã HTTP lỗi trả cho mọi lần gọi.
 */
export function fakeGhn() {
  const calls: GhnCall[] = []
  const state = { fee: 0, fail: 0 }
  const reply = (data: unknown, status = 200) => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () =>
      status >= 400
        ? { code: status, message: "GHN lỗi thử" }
        : { code: 200, message: "Success", data },
  })
  const fetch: GhnFetch = async (url, init) => {
    const parsed = new URL(url)
    const path = parsed.pathname
    calls.push({
      method: init.method,
      path: path + parsed.search,
      headers: init.headers,
      body: init.body
        ? (JSON.parse(init.body) as Record<string, unknown>)
        : undefined,
    })
    if (state.fail) return reply(null, state.fail)
    const id = (name: string) => Number(parsed.searchParams.get(name))
    if (path.endsWith("/v3/master-data/province/all")) return reply(provincesV3)
    if (path.endsWith("/v3/master-data/ward/all-by-province-id"))
      return reply(wardsV3[id("province_id")] ?? null)
    if (path.endsWith("/v2/shipping-order/fee"))
      return reply({ total: state.fee, service_fee: state.fee })
    return reply(null, 404)
  }
  return { calls, state, fetch }
}

/** Provider GHN đã cấu hình (token thử) dùng fetch giả. */
export function ghnProviders(fetch: GhnFetch = fakeGhn().fetch): Provider[] {
  return [
    {
      provide: GhnConfigService,
      useValue: {
        get: () => ({
          baseUrl: GHN_TEST_BASE,
          token: "test-ghn-token",
          shopId: GHN_TEST_SHOP,
        }),
      },
    },
    GhnClientService,
    GhnLocationsService,
    ShippingFeeService,
    { provide: GHN_FETCH, useValue: fetch },
  ]
}
