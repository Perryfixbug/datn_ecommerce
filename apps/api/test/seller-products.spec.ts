import "reflect-metadata"
import type { INestApplication } from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import { Test } from "@nestjs/testing"
import request from "supertest"
import { Prisma } from "../generated/prisma/client.js"
import { ApiExceptionFilter } from "../src/common/filters/api-exception.filter.js"
import { PrismaService } from "../src/infrastructure/database/prisma.service.js"
import { RedisService } from "../src/infrastructure/redis/redis.service.js"
import { AccessTokenGuard } from "../src/modules/auth/access-token.guard.js"
import { JwtService } from "../src/modules/auth/jwt.service.js"
import { SellerProductsController } from "../src/modules/seller-account/seller-products.controller.js"
import { SellerProductsService } from "../src/modules/seller-account/seller-products.service.js"

const form = {
  name: "Ghế",
  description: "Ghế gỗ",
  categoryId: "5",
  imageUrls: ["/media/ghe.png"],
  variants: [{ name: "Gỗ", attributes: "Gỗ", price: "2000", stock: 3 }],
}
type Variant = {
  idBienThe: bigint
  tenBienThe: string
  thuocTinh: string
  gia: string
  tonKho: number
  anh?: string
  version?: number
  deletedAt?: Date
}
type Row = {
  idSanPham: bigint
  idCuaHang: bigint
  idDanhMuc: bigint
  tenSanPham: string
  moTa?: string
  anh?: string
  trangThai: string
  moderationStatus: string
  details: object
  danhSachBienThe: { create: Variant[] }
  deletedAt?: Date
  maSanPham?: string | null
}
describe("Seller API sản phẩm và biến thể", () => {
  let app: INestApplication
  let access: string
  let verified: string
  let openOrder: boolean
  let stored: Row | undefined
  const viewVariant = (item: Variant) => ({
    ...item,
    anh: item.anh ?? null,
    gia: new Prisma.Decimal(item.gia),
    version: item.version ?? 0,
  })
  const view = (row: Row) => ({
    maSanPham: null,
    ...row,
    danhSachChiTietDanhMuc: [],
    danhSachBienThe: row.danhSachBienThe.create
      .filter((item) => !item.deletedAt)
      .map(viewVariant),
  })
  const db = {
    nguoiDung: {
      findUnique: async () => ({
        vaiTro: "NguoiBan",
        trangThai: "HoatDong",
        authVersion: 0,
      }),
    },
    cuaHang: {
      findFirst: async ({
        where,
      }: {
        where: { idCuaHang: bigint; idNguoiBan: bigint }
      }) =>
        where.idCuaHang === 10n && where.idNguoiBan === 20n
          ? { trangThai: "HoatDong", trangThaiXacMinh: verified }
          : null,
    },
    danhMuc: {
      findUnique: async ({ where }: { where: { idDanhMuc: bigint } }) =>
        where.idDanhMuc === 5n ? {} : null,
    },
    danhMucShop: { count: async () => 0 },
    chiTietDonHang: {
      findFirst: async () => (openOrder ? { idDonHang: 30n } : null),
    },
    sanPham: {
      create: async ({ data }: { data: Row }) => {
        stored = data
        return view(data)
      },
      findMany: async ({ where }: { where: { idCuaHang: bigint } }) =>
        stored && !stored.deletedAt && stored.idCuaHang === where.idCuaHang
          ? [view(stored)]
          : [],
      findFirst: async ({
        where,
      }: {
        where: { idCuaHang: bigint; idSanPham: bigint }
      }) =>
        stored &&
        !stored.deletedAt &&
        stored.idCuaHang === where.idCuaHang &&
        stored.idSanPham === where.idSanPham
          ? view(stored)
          : null,
      update: async ({ data }: { data: Partial<Row> }) => {
        Object.assign(
          stored!,
          Object.fromEntries(
            Object.entries(data).filter(([, val]) => val !== undefined)
          )
        )
        return view(stored!)
      },
    },
    bienThe: {
      create: async ({ data }: { data: Variant }) => {
        stored!.danhSachBienThe.create.push(data)
        return viewVariant(data)
      },
      update: async ({
        where,
        data,
      }: {
        where: { idBienThe: bigint }
        data: Partial<Variant>
      }) => {
        const item = stored!.danhSachBienThe.create.find(
          (v) => v.idBienThe === where.idBienThe
        )!
        const nextVersion = (item.version ?? 0) + 1
        Object.assign(
          item,
          Object.fromEntries(
            Object.entries(data).filter(([, val]) => val !== undefined)
          ),
          { version: nextVersion }
        )
        return viewVariant(item)
      },
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(db),
  }
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [SellerProductsController],
      providers: [
        SellerProductsService,
        AccessTokenGuard,
        JwtService,
        { provide: PrismaService, useValue: db },
        {
          provide: RedisService,
          useValue: { isBlacklisted: async () => false },
        },
        {
          provide: ConfigService,
          useValue: new ConfigService({
            JWT_SECRET: "test-only-secret-for-seller-product-tests",
          }),
        },
      ],
    }).compile()
    app = module.createNestApplication()
    app.setGlobalPrefix("api/v1")
    app.useGlobalFilters(new ApiExceptionFilter())
    await app.init()
    access = await module.get(JwtService).signAccessToken({
      id: "20",
      role: "NguoiBan",
      name: "Seller",
      email: "seller@example.test",
    })
  })
  afterAll(async () => app?.close())
  beforeEach(() => {
    verified = "DaXacMinh"
    openOrder = false
    stored = undefined
  })
  const root = "/api/v1/seller/stores/10/products"
  const get = (path = "") =>
    request(app.getHttpServer())
      .get(root + path)
      .auth(access, { type: "bearer" })
  const post = (path: string, body: object) =>
    request(app.getHttpServer())
      .post(root + path)
      .auth(access, { type: "bearer" })
      .send(body)
  const patch = (path: string, body: object) =>
    request(app.getHttpServer())
      .patch(root + path)
      .auth(access, { type: "bearer" })
      .send(body)
  const del = (path: string) =>
    request(app.getHttpServer())
      .delete(root + path)
      .auth(access, { type: "bearer" })

  it("tự đăng bán khi đủ hồ sơ và chỉ liệt kê trong shop sở hữu", async () => {
    await request(app.getHttpServer()).get(root).expect(401)
    await request(app.getHttpServer())
      .get(root.replace("/10/", "/11/"))
      .auth(access, { type: "bearer" })
      .expect(404)
    verified = "ChoDuyet"
    await post("", form).expect(409)
    verified = "DaXacMinh"
    await post("", { ...form, imageUrls: [] }).expect(400)
    await post("", { ...form, shopCategoryIds: ["6"] }).expect(400)
    await post("", {
      ...form,
      variants: [...form.variants, { ...form.variants[0], attributes: " gỗ " }],
    }).expect(400)
    const created = await post("", form).expect(201)
    expect(created.body).toMatchObject({
      status: "Hien",
      moderationStatus: "DaDuyet",
      price: "2000",
      stock: 3,
      variantCount: 1,
    })
    // Mã sản phẩm công khai sinh khi tạo: tiền tố SP, chữ in hoa và số, không có "-".
    expect(created.body.code).toMatch(/^SP[A-Z0-9]{1,18}$/)
    expect(stored?.maSanPham).toBe(created.body.code)
    expect((await get("?limit=1").expect(200)).body).toMatchObject({
      items: [
        {
          productId: created.body.productId,
          code: created.body.code,
          price: "2000",
        },
      ],
      nextCursor: null,
    })
    await get("?limit=1.5").expect(400)
  })

  it("giữ khóa Admin và xóa mềm sau khi đơn hoàn tất", async () => {
    const created = await post("", form).expect(201)
    const path = "/" + created.body.productId
    stored!.trangThai = "Khoa"
    await patch(path, { visibility: "Hien" }).expect(409)
    expect(
      (await patch(path, { name: "Ghế mới" }).expect(200)).body.status
    ).toBe("Khoa")
    openOrder = true
    await del(path).expect(409)
    expect(stored?.deletedAt).toBeUndefined()
    openOrder = false
    await del(path).expect(204)
    expect(stored?.deletedAt).toBeInstanceOf(Date)
    expect((await get().expect(200)).body.items).toEqual([])
  })

  it("đổi giá và tồn theo phiên bản, chặn tổ hợp trùng và bảo toàn biến thể cuối", async () => {
    const created = await post("", form).expect(201)
    const collection = "/" + created.body.productId + "/variants"
    const first = collection + "/" + created.body.variants[0].variantId
    await del(first).expect(409)
    await post(collection, form.variants[0]!).expect(409)
    const second = await post(collection, {
      name: "Nhựa",
      attributes: "Nhựa",
      price: "1500",
      stock: 2,
    }).expect(201)
    await patch(first, { stock: -1, version: 0 }).expect(400)
    expect(
      (await patch(first, { stock: 8, price: "1000", version: 0 }).expect(200))
        .body
    ).toMatchObject({ stock: 8, price: "1000", version: 1 })
    await patch(first, { stock: 7, version: 0 }).expect(409)
    openOrder = true
    await del(collection + "/" + second.body.variantId).expect(409)
    openOrder = false
    await del(collection + "/" + second.body.variantId).expect(204)
    await patch(collection + "/" + second.body.variantId, {
      stock: 1,
      version: 1,
    }).expect(404)
  })

  it("lưu giá sỉ theo biến thể, từ chối khoảng trùng và bảo vệ giá lẻ", async () => {
    const created = await post("", form).expect(201)
    const product = "/" + created.body.productId
    const first = created.body.variants[0].variantId
    const other = await post(product + "/variants", {
      name: "Nhựa",
      attributes: "Nhựa",
      price: "3000",
      stock: 4,
    }).expect(201)
    const put = (body: object) =>
      request(app.getHttpServer())
        .put(root + product + "/wholesale-prices")
        .auth(access, { type: "bearer" })
        .send(body)
    const tiers = [
      { minQuantity: 10, unitPrice: "1200" },
      { minQuantity: 3, maxQuantity: 9, unitPrice: "1600" },
    ]
    const input = { variantId: first, version: 0, tiers }
    await put({ ...input, variantId: "1" }).expect(404)
    await put({
      ...input,
      tiers: [{ minQuantity: 2.5, unitPrice: "1000" }],
    }).expect(400)
    await put({
      ...input,
      tiers: [{ minQuantity: 2, unitPrice: "2001" }],
    }).expect(400)
    await put({
      ...input,
      tiers: [
        { minQuantity: 2, maxQuantity: 5, unitPrice: "1700" },
        { minQuantity: 5, unitPrice: "1500" },
      ],
    }).expect(400)
    const saved = await put(input).expect(200)
    expect(saved.body).toEqual({
      variantId: first,
      version: 1,
      tiers: [tiers[1], tiers[0]],
    })
    await put(input).expect(409)

    const readBack = await get(product).expect(200)
    const variants = readBack.body.variants as Array<{
      variantId: string
      wholesaleTiers: unknown[]
    }>
    expect(
      variants.find((item) => item.variantId === first)?.wholesaleTiers
    ).toEqual(saved.body.tiers)
    expect(
      variants.find((item) => item.variantId === other.body.variantId)
        ?.wholesaleTiers
    ).toEqual([])
    await patch(product + "/variants/" + first, {
      price: "1000",
      version: 1,
    }).expect(409)
    await put({ ...input, version: 1, tiers: [] }).expect(200)
    await patch(product + "/variants/" + first, {
      price: "1000",
      version: 2,
    }).expect(200)
  })
})
