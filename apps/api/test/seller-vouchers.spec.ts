import "reflect-metadata"
import type { INestApplication } from "@nestjs/common"
import request from "supertest"
import {
  StoreVouchersGetVoucherResponse,
  StoreVouchersListResponse,
} from "../../../packages/api-contract/src/generated/shop.js"
import {
  voucherDiscount,
  voucherProblem,
} from "../src/modules/shop-checkout/checkout-pricing.js"
import { SellerVouchersController } from "../src/modules/seller-vouchers/seller-vouchers.controller.js"
import { SellerVouchersService } from "../src/modules/seller-vouchers/seller-vouchers.service.js"
import { FakeDb } from "./shop-fake-db.js"
import {
  BUYER_A,
  BUYER_B,
  DAY,
  SELLER,
  createShopApp,
  seed,
} from "./shop-test-app.js"

type Row = Record<string, unknown>

const OTHER_SELLER = 4n

describe("API voucher người bán (S-052, S-054)", () => {
  let app: INestApplication
  let fake: FakeDb
  const tokens = new Map<bigint, string>()
  const now = Date.now()

  beforeAll(async () => {
    fake = new FakeDb()
    const created = await createShopApp(
      fake,
      [SellerVouchersController],
      [SellerVouchersService]
    )
    app = created.app
    tokens.set(SELLER, await created.token(SELLER, "NguoiBan"))
    tokens.set(OTHER_SELLER, await created.token(OTHER_SELLER, "NguoiBan"))
    tokens.set(BUYER_A, await created.token(BUYER_A))
  })
  afterAll(async () => {
    await app?.close()
  })
  beforeEach(() => {
    fake.tables = seed(new Date(now))
    fake.tables.nguoiDung!.push({
      idNguoiDung: OTHER_SELLER,
      vaiTro: "NguoiBan",
      trangThai: "HoatDong",
      authVersion: 0,
    })
    fake.tables.cuaHang!.push({
      idCuaHang: 20n,
      idNguoiBan: OTHER_SELLER,
      tenShop: "Shop Khác",
      trangThai: "HoatDong",
      trangThaiXacMinh: "DaXacMinh",
    })
    fake.tables.voucher!.forEach((row, index) => {
      const at = new Date(now - (10 - index) * DAY)
      row.createdAt = at
      row.updatedAt = at
    })
    fake.tables.luotDungVoucher = [
      {
        idVoucher: 500n,
        idCuaHang: 10n,
        idNguoiMua: BUYER_B,
        idDonHang: 900n,
      },
    ]
  })

  const base = (store: bigint | string = 10n) =>
    `/api/v1/seller/stores/${store}/vouchers`
  const as = (user: bigint) => tokens.get(user)!
  const input = (overrides: Row = {}) => ({
    name: "Giảm 50 nghìn",
    code: "GIAM50K",
    discountType: "SoTien",
    discountValue: "50000",
    minOrderValue: "200000",
    usageLimit: 10,
    startsAt: new Date(now - DAY).toISOString(),
    endsAt: new Date(now + 7 * DAY).toISOString(),
    ...overrides,
  })
  const post = (body: unknown, store: bigint | string = 10n, user = SELLER) =>
    request(app.getHttpServer())
      .post(base(store))
      .set("Authorization", as(user))
      .send(body as object)

  it("yêu cầu phiên người bán và quyền sở hữu gian hàng", async () => {
    await request(app.getHttpServer()).get(base()).expect(401)
    await request(app.getHttpServer())
      .get(base())
      .set("Authorization", as(BUYER_A))
      .expect(403)
    const other = await request(app.getHttpServer())
      .get(base())
      .set("Authorization", as(OTHER_SELLER))
      .expect(404)
    expect(other.body.error.code).toBe("NOT_FOUND")
    await post(input(), 20n).expect(404)
    await post(input(), 999n).expect(404)
    expect(fake.tables.voucher).toHaveLength(3)
  })

  it("tạo voucher với các trường checkout đọc được đúng nghĩa", async () => {
    const res = await post(
      input({
        code: "PT20",
        discountType: "PhanTram",
        discountValue: "20",
        maxDiscount: "30000",
      })
    ).expect(201)
    const voucher = StoreVouchersGetVoucherResponse.parse(res.body)
    expect(voucher).toMatchObject({
      storeId: "10",
      code: "PT20",
      discountType: "PhanTram",
      discountValue: "20",
      maxDiscount: "30000",
      minOrderValue: "200000",
      usageLimit: 10,
      usedCount: 0,
      status: "DangDienRa",
    })
    const row = fake.tables.voucher!.find((item) => item.code === "PT20")!
    expect(row).toMatchObject({
      idCuaHang: 10n,
      loaiGiam: "PhanTram",
      giaTri: "20",
      giamToiDa: "30000",
      donToiThieu: "200000",
      soLuong: 10,
      trangThai: "DangChay",
      thoiGianKetThucSom: null,
    })
    const terms = row as Parameters<typeof voucherDiscount>[0]
    expect(voucherDiscount(terms, 100000n)).toBe(0n)
    expect(voucherDiscount(terms, 1000000n)).toBe(30000n)
    expect(voucherDiscount(terms, 200000n)).toBe(30000n)
    expect(voucherDiscount(terms, 120000n * 2n)).toBe(30000n)
    expect(
      voucherProblem(
        {
          ...(row as Parameters<typeof voucherProblem>[0]),
          usedCount: 0,
          usedByBuyer: false,
        },
        new Date(now)
      )
    ).toBeNull()

    const amount = await post(input()).expect(201)
    expect(amount.body).toMatchObject({
      discountType: "SoTien",
      maxDiscount: null,
      status: "DangDienRa",
    })
    const upcoming = await post(
      input({
        code: "SAPTOI2",
        startsAt: new Date(now + DAY).toISOString(),
        minOrderValue: undefined,
      })
    ).expect(201)
    expect(upcoming.body).toMatchObject({
      status: "SapDienRa",
      minOrderValue: "0",
    })
  })

  it("mã duy nhất theo từng gian hàng (R-21)", async () => {
    const taken = await post(input({ code: "GIAM10" })).expect(409)
    expect(taken.body.error.code).toBe("VOUCHER_CODE_TAKEN")
    await post(input({ code: "GIAM10" }), 11n).expect(201)
    expect(
      fake.tables.voucher!.filter((row) => row.code === "GIAM10")
    ).toHaveLength(2)
  })

  it("từ chối dữ liệu sai và gian hàng không được bán, không ghi dữ liệu", async () => {
    const bad = [
      input({ endsAt: new Date(now - 2 * DAY).toISOString() }),
      input({ discountType: "PhanTram", discountValue: "20" }),
      input({
        discountType: "PhanTram",
        discountValue: "101",
        maxDiscount: "1000",
      }),
      input({ maxDiscount: "1000" }),
      input({ code: "giam50k" }),
      input({ code: "AB" }),
      input({ usageLimit: 1.5 }),
      input({ usageLimit: 0 }),
      input({ discountValue: "0" }),
      input({ name: "   " }),
      input({ startsAt: "2026-11-29T10:00:00" }),
      input({ extra: true }),
    ]
    for (const body of bad) await post(body).expect(400)
    const closed = await post(input(), 12n).expect(403)
    expect(closed.body.error.code).toBe("STORE_NOT_SELLING")
    expect(fake.tables.voucher).toHaveLength(3)
  })

  it("liệt kê voucher mới trước, trạng thái tính theo lượt dùng và thời gian", async () => {
    const res = await request(app.getHttpServer())
      .get(base())
      .set("Authorization", as(SELLER))
      .expect(200)
    const list = StoreVouchersListResponse.parse(res.body)
    expect(list.total).toBe(3)
    expect(
      list.items.map((item) => [item.voucherId, item.status, item.usedCount])
    ).toEqual([
      ["502", "SapDienRa", 0],
      ["501", "HetLuot", 0],
      ["500", "DangDienRa", 1],
    ])

    const used = await request(app.getHttpServer())
      .get(`${base()}?status=HetLuot`)
      .set("Authorization", as(SELLER))
      .expect(200)
    expect(used.body.items.map((item: Row) => item.voucherId)).toEqual(["501"])
    const search = await request(app.getHttpServer())
      .get(`${base()}?search=giam`)
      .set("Authorization", as(SELLER))
      .expect(200)
    expect(search.body.items.map((item: Row) => item.code)).toEqual(["GIAM10"])

    const first = await request(app.getHttpServer())
      .get(`${base()}?limit=2`)
      .set("Authorization", as(SELLER))
      .expect(200)
    expect(first.body.items).toHaveLength(2)
    const second = await request(app.getHttpServer())
      .get(`${base()}?limit=2&cursor=${first.body.nextCursor}`)
      .set("Authorization", as(SELLER))
      .expect(200)
    expect(second.body.items.map((item: Row) => item.voucherId)).toEqual([
      "500",
    ])
    expect(second.body.nextCursor).toBeNull()

    for (const query of ["limit=0", "limit=abc", "status=Khac", "cursor=x"])
      await request(app.getHttpServer())
        .get(`${base()}?${query}`)
        .set("Authorization", as(SELLER))
        .expect(400)
    const empty = await request(app.getHttpServer())
      .get(base(11n))
      .set("Authorization", as(SELLER))
      .expect(200)
    expect(empty.body).toEqual({ nextCursor: null, total: 0, items: [] })
  })

  it("chi tiết chỉ trong gian hàng sở hữu", async () => {
    const res = await request(app.getHttpServer())
      .get(`${base()}/500`)
      .set("Authorization", as(SELLER))
      .expect(200)
    expect(res.body).toMatchObject({ code: "GIAM10", usedCount: 1 })
    await request(app.getHttpServer())
      .get(`${base(11n)}/500`)
      .set("Authorization", as(SELLER))
      .expect(404)
    await request(app.getHttpServer())
      .get(`${base()}/abc`)
      .set("Authorization", as(SELLER))
      .expect(400)
  })

  it("kết thúc sớm: checkout không áp được nữa, gọi lại trả trạng thái hiện tại", async () => {
    await request(app.getHttpServer())
      .post(`${base(20n)}/500/end`)
      .set("Authorization", as(OTHER_SELLER))
      .expect(404)
    await request(app.getHttpServer())
      .post(`${base()}/500/end`)
      .set("Authorization", as(OTHER_SELLER))
      .expect(404)
    expect(fake.tables.voucher![0]!.thoiGianKetThucSom).toBeNull()

    const ended = await request(app.getHttpServer())
      .post(`${base()}/500/end`)
      .set("Authorization", as(SELLER))
      .expect(200)
    expect(StoreVouchersGetVoucherResponse.parse(ended.body)).toMatchObject({
      status: "DaKetThuc",
      usedCount: 1,
    })
    const row = fake.tables.voucher![0]!
    const endedAt = row.thoiGianKetThucSom as Date
    expect(endedAt).toBeInstanceOf(Date)
    expect(
      voucherProblem(
        {
          ...(row as Parameters<typeof voucherProblem>[0]),
          usedCount: 1,
          usedByBuyer: false,
        },
        new Date()
      )
    ).toBe("VOUCHER_ENDED")

    const again = await request(app.getHttpServer())
      .post(`${base()}/500/end`)
      .set("Authorization", as(SELLER))
      .expect(200)
    expect(again.body.status).toBe("DaKetThuc")
    expect(row.thoiGianKetThucSom).toBe(endedAt)
    expect(fake.tables.luotDungVoucher).toHaveLength(1)
  })
})
