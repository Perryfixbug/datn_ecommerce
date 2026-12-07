import "reflect-metadata"
import { ConfigService } from "@nestjs/config"
import { HttpException } from "@nestjs/common"
import {
  GhnClientService,
  type GhnFetch,
} from "../src/modules/shipping/ghn-client.service.js"
import { GhnConfigService } from "../src/modules/shipping/ghn-config.service.js"
import { GhnLocationsService } from "../src/modules/shipping/ghn-locations.service.js"
import {
  fullNameKey,
  matchByName,
  nameKey,
} from "../src/modules/shipping/place-names.js"
import { isShippingUnavailable } from "../src/modules/shipping/shipping-errors.js"
import {
  ShippingFeeService,
  packageOf,
  type ShippingLine,
} from "../src/modules/shipping/shipping-fee.service.js"
import { GHN_TEST_BASE, fakeGhn } from "./ghn-test.js"

const config = {
  get: () => ({ baseUrl: GHN_TEST_BASE, token: "t", shopId: 885 }),
} as unknown as GhnConfigService

function services(fetch: GhnFetch, cfg = config) {
  const client = new GhnClientService(cfg, fetch)
  const locations = new GhnLocationsService(client)
  return {
    client,
    locations,
    fees: new ShippingFeeService(client, locations),
  }
}

const line = (over: Partial<ShippingLine> = {}): ShippingLine => ({
  name: "Ghế",
  quantity: 1,
  weightGrams: 5000,
  lengthCm: 60,
  widthCm: 40,
  heightCm: 30,
  value: 100000n,
  ...over,
})

const feeInput = {
  from: { wardId: 2001, address: "Kho" },
  to: { wardId: 2002, address: "Số 1" },
  serviceTypeId: 2 as const,
  weight: 1000,
  length: 10,
  width: 10,
  height: 10,
  insuranceValue: 0,
}

const status = async (work: Promise<unknown>) => {
  try {
    await work
  } catch (error) {
    return error instanceof HttpException
      ? [error.getStatus(), (error.getResponse() as { code: string }).code]
      : ["other", String(error)]
  }
  return ["ok"]
}

describe("so khớp tên địa giới", () => {
  it("bỏ dấu, gộp Hoà/Hòa và bỏ tiền tố cấp hành chính", () => {
    expect(nameKey("Thành phố Đồng Nai")).toBe("dong nai")
    expect(nameKey("Tỉnh Đồng Nai")).toBe("dong nai")
    expect(nameKey("Xã Thuận Hoà")).toBe(nameKey("Xã Thuận Hòa"))
    expect(nameKey("Phường 1")).toBe("1")
    expect(fullNameKey("Phường Ba Đình")).toBe("phuong ba dinh")
  })

  it("ưu tiên trùng cả tiền tố; tên bỏ tiền tố chỉ khớp khi duy nhất", () => {
    const items = [{ name: "Phường Hòa Bình" }, { name: "Xã Hòa Bình" }]
    const names = (item: { name: string }) => [item.name]
    expect(matchByName(items, "Xã Hoà Bình", names)).toBe(items[1])
    expect(matchByName(items, "Thị trấn Hòa Bình", names)).toBeUndefined()
    expect(matchByName([items[0]!], "Hòa Bình", names)).toBe(items[0])
  })
})

describe("kiện hàng GHN", () => {
  it("dưới 20 kg dùng dịch vụ hàng nhẹ, chồng theo chiều cao, khai giá có trần", () => {
    expect(
      packageOf([
        line({ quantity: 2 }),
        line({ lengthCm: 90, value: 9_000_000n }),
      ])
    ).toEqual({
      serviceTypeId: 2,
      weight: 15000,
      length: 90,
      width: 40,
      height: 90,
      insuranceValue: 5_000_000,
      items: undefined,
    })
  })

  it("từ 20 kg dùng hàng nặng kèm từng kiện; cạnh tối đa 200 cm", () => {
    const pack = packageOf([
      line({ weightGrams: 25000, heightCm: 150, quantity: 2 }),
    ])
    expect(pack).toMatchObject({
      serviceTypeId: 5,
      weight: 50000,
      height: 200,
      items: [
        {
          name: "Ghế",
          quantity: 2,
          weight: 25000,
          length: 60,
          width: 40,
          height: 150,
        },
      ],
    })
  })

  it("số đo thật vượt giới hạn GHN thì chỉ khai mức tối đa", () => {
    const pack = packageOf([
      line({ weightGrams: 80000, lengthCm: 250, widthCm: 90, heightCm: 300 }),
    ])
    expect(pack).toMatchObject({
      serviceTypeId: 5,
      weight: 50000,
      length: 200,
      width: 90,
      height: 200,
      items: [
        { quantity: 1, weight: 50000, length: 200, width: 90, height: 200 },
      ],
    })
  })
})

describe("dịch vụ GHN", () => {
  it("đọc cấu hình: thiếu token/shop thì null, mặc định môi trường thử", () => {
    const read = (env: Record<string, string>) =>
      new GhnConfigService(new ConfigService(env)).get()
    expect(read({})).toBeNull()
    expect(read({ GHN_TOKEN: "x", GHN_SHOP_ID: "abc" })).toBeNull()
    expect(read({ GHN_TOKEN: "x", GHN_SHOP_ID: "12" })).toEqual({
      baseUrl: "https://dev-online-gateway.ghn.vn",
      token: "x",
      shopId: 12,
    })
    expect(
      read({ GHN_TOKEN: "x", GHN_SHOP_ID: "12", GHN_API_URL: "https://a.b/" })
    ).toMatchObject({ baseUrl: "https://a.b" })
  })

  it("thiếu cấu hình, lỗi mạng hay GHN từ chối đều là 503 SHIPPING_UNAVAILABLE", async () => {
    const ghn = fakeGhn()
    const none = services(ghn.fetch, {
      get: () => null,
    } as unknown as GhnConfigService)
    expect(await status(none.client.provincesV3())).toEqual([
      503,
      "SHIPPING_UNAVAILABLE",
    ])
    const offline = services(async () => {
      throw new Error("ECONNRESET")
    })
    const failure = await offline.client.provincesV3().catch((e: unknown) => e)
    expect(isShippingUnavailable(failure)).toBe(true)
    expect(isShippingUnavailable(new Error("x"))).toBe(false)

    // GHN từ chối dữ liệu (4xx): vẫn 503 để checkout báo thử lại, kèm lý do.
    ghn.state.fail = 400
    const ok = services(ghn.fetch)
    const rejected = await ok.client.fee(feeInput).catch((e: unknown) => e)
    expect(isShippingUnavailable(rejected)).toBe(true)
    expect(
      (rejected as { getResponse(): { message: string } }).getResponse().message
    ).toBe("Chưa tính được phí vận chuyển: GHN lỗi thử")
    ghn.state.fail = 401
    expect(await status(ok.client.fee(feeInput))).toEqual([
      503,
      "SHIPPING_UNAVAILABLE",
    ])
  })

  it("phí trả về không phải số → 503", async () => {
    const weird: GhnFetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({ code: 200, data: {} }),
    })
    const { client } = services(weird)
    expect(await status(client.fee(feeInput))).toEqual([
      503,
      "SHIPPING_UNAVAILABLE",
    ])
  })

  it("cache danh mục và phí: gọi lại không ra mạng; lỗi không bị giữ", async () => {
    const ghn = fakeGhn()
    ghn.state.fee = 41000
    const { fees, locations } = services(ghn.fetch)
    const from = {
      province: "Thành phố Hà Nội",
      ward: "Phường Ba Đình",
      detail: "Kho",
    }
    const to = { province: "Hà Nội", ward: "Phường Hoàn Kiếm", detail: "Số 1" }
    expect(await fees.quote(from, to, [line()])).toBe(41000n)
    const calls = ghn.calls.length
    ghn.state.fee = 99000
    expect(await fees.quote(from, to, [line()])).toBe(41000n)
    expect(ghn.calls.length).toBe(calls)
    // Hết hạn cache phí (30 phút) thì gọi lại GHN.
    expect(
      await fees.quote(from, to, [line()], Date.now() + 31 * 60 * 1000)
    ).toBe(99000n)

    expect(await status(locations.wardIdV3("Tỉnh Không Có", "Xã A"))).toEqual([
      503,
      "SHIPPING_UNAVAILABLE",
    ])
    expect(
      await status(locations.wardIdV3("Thành phố Hà Nội", "Phường Không Có"))
    ).toEqual([503, "SHIPPING_UNAVAILABLE"])

    const flaky = fakeGhn()
    flaky.state.fail = 500
    const retry = services(flaky.fetch)
    expect(await status(retry.locations.provincesV3())).toEqual([
      503,
      "SHIPPING_UNAVAILABLE",
    ])
    flaky.state.fail = 0
    expect(await retry.locations.provincesV3()).toHaveLength(2)
  })
})
