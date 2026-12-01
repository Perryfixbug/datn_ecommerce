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
import { groupCart, lineStatus } from "../src/modules/shop-cart/cart-lines.js"
import { ShopCartController } from "../src/modules/shop-cart/shop-cart.controller.js"
import { ShopCartService } from "../src/modules/shop-cart/shop-cart.service.js"
import { PublicCatalogPolicy } from "../src/modules/shop-catalog/public-catalog.policy.js"

type Row = Record<string, unknown>

function test(value: unknown, condition: unknown): boolean {
  if (condition === null || typeof condition !== "object")
    return value === condition
  const cond = condition as Row
  if ("in" in cond) return (cond.in as unknown[]).includes(value)
  if ("not" in cond) return value !== cond.not
  return matches(value as Row, cond)
}
function matches(row: Row, where: Row | undefined): boolean {
  if (!where) return true
  return Object.entries(where).every(
    ([key, condition]) => condition === undefined || test(row[key], condition)
  )
}

type Line = {
  idNguoiMua: bigint
  idBienThe: bigint
  soLuong: number
  ngayThem: Date
  updatedAt: Date
}

describe("Quy tắc thuần của giỏ hàng", () => {
  it("xác định tình trạng dòng giỏ", () => {
    expect(lineStatus(false, 10, 1)).toBe("NgungBan")
    expect(lineStatus(true, 0, 1)).toBe("HetHang")
    expect(lineStatus(true, 1, 2)).toBe("KhongDuTon")
    expect(lineStatus(true, 2, 2)).toBe("ConHang")
  })

  it("nhóm theo gian hàng có dòng mới nhất và sắp dòng mới nhất trước", () => {
    const line = (itemId: string, storeId: string, addedAt: string) => ({
      itemId,
      storeId,
      storeCode: "CH" + storeId,
      storeName: "Shop " + storeId,
      productId: "1",
      productCode: "SP1",
      variantId: itemId,
      name: "SP",
      variantName: "BT",
      imageUrl: null,
      quantity: 2,
      price: "1",
      basePrice: "1",
      lineTotal: "2",
      stock: 5,
      status: "ConHang" as const,
      addedAt,
    })
    const cart = groupCart([
      line("1", "10", "2026-01-01T00:00:00.000Z"),
      line("2", "11", "2026-01-02T00:00:00.000Z"),
      line("3", "10", "2026-01-03T00:00:00.000Z"),
      line("4", "10", "2026-01-03T00:00:00.000Z"),
    ])
    expect(cart.groups.map((group) => group.storeId)).toEqual(["10", "11"])
    expect(cart.groups[0]).toMatchObject({ storeCode: "CH10" })
    expect(cart.groups[0]!.items[0]).not.toHaveProperty("storeCode")
    expect(cart.groups[0]!.items.map((item) => item.itemId)).toEqual([
      "4",
      "3",
      "1",
    ])
    expect(cart.groups[0]!.items[0]).not.toHaveProperty("storeId")
    expect(cart).toMatchObject({ itemCount: 4, totalQuantity: 8 })
  })
})

describe("Shop API giỏ hàng", () => {
  let app: INestApplication
  let buyer: string
  let other: string
  let seller: string
  let lines: Line[]
  const stores: Row[] = [
    {
      idCuaHang: 10n,
      maShop: "CH10",
      tenShop: "Nhà Gỗ",
      trangThai: "HoatDong",
      trangThaiXacMinh: "DaXacMinh",
    },
    {
      idCuaHang: 11n,
      maShop: "CH11",
      tenShop: "Sofa SG",
      trangThai: "HoatDong",
      trangThaiXacMinh: "DaXacMinh",
    },
    {
      idCuaHang: 12n,
      maShop: "CH12",
      tenShop: "Tạm đóng",
      trangThai: "TamDong",
      trangThaiXacMinh: "DaXacMinh",
    },
  ]
  const product = (idSanPham: bigint, idCuaHang: bigint): Row => ({
    idSanPham,
    idCuaHang,
    maSanPham: "SP" + idSanPham,
    tenSanPham: "Sản phẩm " + idSanPham,
    anh: "/media/" + idSanPham + ".png",
    trangThai: "Hien",
    moderationStatus: "DaDuyet",
    deletedAt: null,
    cuaHang: stores.find((row) => row.idCuaHang === idCuaHang),
  })
  const products = [
    product(100n, 10n),
    product(101n, 11n),
    product(104n, 12n),
    product(109n, 10n),
  ]
  const variant = (
    idBienThe: bigint,
    idSanPham: bigint,
    gia: string,
    tonKho: number,
    extra: Row = {}
  ): Row => ({
    idBienThe,
    idSanPham,
    tenBienThe: "Biến thể " + idBienThe,
    anh: null,
    gia: new Prisma.Decimal(gia),
    tonKho,
    wholesaleTiers: [],
    deletedAt: null,
    sanPham: products.find((row) => row.idSanPham === idSanPham),
    ...extra,
  })
  const variants = [
    variant(1000n, 100n, "5000000", 3, {
      anh: "/media/1000.png",
      wholesaleTiers: [
        { minQuantity: 2, maxQuantity: 4, unitPrice: "4500000" },
      ],
    }),
    variant(1001n, 100n, "7000000", 0),
    variant(1002n, 100n, "6000000", 10),
    variant(1010n, 101n, "2000000", 5),
    variant(1040n, 104n, "1000000", 5),
    variant(1090n, 109n, "1000000", 5, { deletedAt: new Date() }),
  ]
  const find = (id: bigint) => variants.find((row) => row.idBienThe === id)!
  const keyOf = (where: Row) =>
    where.idNguoiMua_idBienThe as { idNguoiMua: bigint; idBienThe: bigint }
  const lineAt = (where: Row) => {
    const key = keyOf(where)
    return lines.find(
      (row) =>
        row.idNguoiMua === key.idNguoiMua && row.idBienThe === key.idBienThe
    )
  }
  const join = (row: Line) => ({ ...row, bienThe: find(row.idBienThe) })
  const db = {
    nguoiDung: {
      findUnique: async ({ where }: { where: { idNguoiDung: bigint } }) => ({
        vaiTro: where.idNguoiDung === 30n ? "NguoiBan" : "NguoiMua",
        trangThai: "HoatDong",
        authVersion: 0,
      }),
    },
    bienThe: {
      findFirst: async ({ where }: { where: Row }) =>
        variants.find((row) => matches(row, where)) ?? null,
    },
    chiTietGioHang: {
      findMany: async ({ where }: { where: { idNguoiMua: bigint } }) =>
        lines.filter((row) => row.idNguoiMua === where.idNguoiMua).map(join),
      findUnique: async ({ where }: { where: Row }) => {
        const row = lineAt(where)
        return row ? join(row) : null
      },
      create: async ({ data }: { data: Line }) => {
        lines.push(data)
        return data
      },
      update: async ({ where, data }: { where: Row; data: Partial<Line> }) =>
        Object.assign(lineAt(where)!, data),
      delete: async ({ where }: { where: Row }) => {
        const row = lineAt(where)!
        lines = lines.filter((item) => item !== row)
        return row
      },
      deleteMany: async ({
        where,
      }: {
        where: { idNguoiMua: bigint; idBienThe: bigint }
      }) => {
        const before = lines.length
        lines = lines.filter(
          (row) =>
            row.idNguoiMua !== where.idNguoiMua ||
            row.idBienThe !== where.idBienThe
        )
        return { count: before - lines.length }
      },
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(db),
  }

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ShopCartController],
      providers: [
        ShopCartService,
        PublicCatalogPolicy,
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
            JWT_SECRET: "test-only-secret-for-shop-cart-tests",
          }),
        },
      ],
    }).compile()
    app = module.createNestApplication()
    app.setGlobalPrefix("api/v1")
    app.useGlobalFilters(new ApiExceptionFilter())
    await app.init()
    const jwt = module.get(JwtService)
    const sign = (id: string, role: string) =>
      jwt.signAccessToken({ id, role, name: id, email: id + "@example.test" })
    buyer = await sign("1", "NguoiMua")
    other = await sign("2", "NguoiMua")
    seller = await sign("30", "NguoiBan")
  })
  afterAll(async () => app?.close())
  beforeEach(() => {
    lines = [
      {
        idNguoiMua: 2n,
        idBienThe: 1010n,
        soLuong: 1,
        ngayThem: new Date("2026-01-01T00:00:00.000Z"),
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      },
    ]
    find(1000n).tonKho = 3
    stores[0]!.trangThai = "HoatDong"
  })

  const call = (
    method: "get" | "post" | "patch" | "delete",
    path: string,
    token = buyer
  ) =>
    request(app.getHttpServer())
      [method]("/api/v1/cart" + path)
      .auth(token, { type: "bearer" })
  const add = (variantId: string, quantity: number, productId = "100") =>
    call("post", "/items").send({ productId, variantId, quantity })
  const setAddedAt = (id: bigint, value: string) => {
    lines.find(
      (row) => row.idNguoiMua === 1n && row.idBienThe === id
    )!.ngayThem = new Date(value)
  }

  it("yêu cầu phiên người mua và trả giỏ trống", async () => {
    await request(app.getHttpServer()).get("/api/v1/cart").expect(401)
    await call("get", "", seller).expect(403)
    expect((await call("get", "").expect(200)).body).toEqual({
      groups: [],
      itemCount: 0,
      totalQuantity: 0,
    })
  })

  it("thêm cộng dồn, áp giá sỉ và chặn vượt tồn", async () => {
    await add("1000", 1).expect(200)
    const { body } = await add("1000", 1).expect(200)
    expect(body).toEqual({
      groups: [
        {
          storeId: "10",
          storeCode: "CH10",
          storeName: "Nhà Gỗ",
          items: [
            {
              itemId: "1000",
              productId: "100",
              productCode: "SP100",
              variantId: "1000",
              name: "Sản phẩm 100",
              variantName: "Biến thể 1000",
              imageUrl: "/media/1000.png",
              quantity: 2,
              price: "4500000",
              basePrice: "5000000",
              lineTotal: "9000000",
              stock: 3,
              status: "ConHang",
              addedAt: expect.any(String),
            },
          ],
        },
      ],
      itemCount: 1,
      totalQuantity: 2,
    })
    const over = await add("1000", 2).expect(409)
    expect(over.body.error.code).toBe("INSUFFICIENT_STOCK")
    expect(lines.find((row) => row.idBienThe === 1000n)?.soLuong).toBe(2)
    expect((await add("1001", 1).expect(409)).body.error.code).toBe(
      "VARIANT_UNAVAILABLE"
    )
    for (const [variantId, productId] of [
      ["1040", "104"],
      ["1090", "109"],
      ["1010", "100"],
      ["9999", "100"],
    ])
      expect(
        (await add(variantId!, 1, productId).expect(404)).body.error.code
      ).toBe("VARIANT_NOT_FOUND")
  })

  it("từ chối body sai hợp đồng", async () => {
    await add("1000", 0).expect(400)
    await add("1000", 1.5).expect(400)
    await call("post", "/items")
      .send({ productId: "100", variantId: "1000", quantity: 1, price: "1" })
      .expect(400)
    await call("post", "/items")
      .send({
        productId: "100",
        variantId: "9223372036854775808",
        quantity: 1,
      })
      .expect(400)
    await call("patch", "/items/1000").send({}).expect(400)
    await call("patch", "/items/abc").send({ quantity: 1 }).expect(400)
    await call("delete", "/items/0").expect(400)
  })

  it("nhóm theo gian hàng và tính tình trạng dòng tại thời điểm đọc", async () => {
    await add("1000", 2).expect(200)
    await add("1010", 1, "101").expect(200)
    await add("1002", 1).expect(200)
    setAddedAt(1000n, "2026-01-01T00:00:00.000Z")
    setAddedAt(1010n, "2026-01-02T00:00:00.000Z")
    setAddedAt(1002n, "2026-01-03T00:00:00.000Z")
    let cart = (await call("get", "").expect(200)).body
    expect(
      cart.groups.map((group: { storeId: string }) => group.storeId)
    ).toEqual(["10", "11"])
    expect(
      cart.groups[0].items.map((item: { itemId: string }) => item.itemId)
    ).toEqual(["1002", "1000"])
    expect(cart).toMatchObject({ itemCount: 3, totalQuantity: 4 })
    find(1000n).tonKho = 1
    cart = (await call("get", "").expect(200)).body
    expect(cart.groups[0].items[1]).toMatchObject({
      status: "KhongDuTon",
      stock: 1,
    })
    find(1000n).tonKho = 0
    cart = (await call("get", "").expect(200)).body
    expect(cart.groups[0].items[1].status).toBe("HetHang")
    stores[0]!.trangThai = "TamDong"
    cart = (await call("get", "").expect(200)).body
    expect(cart.groups[0].items[1]).toMatchObject({
      status: "NgungBan",
      stock: 0,
    })
    expect(
      (await call("patch", "/items/1000").send({ quantity: 1 }).expect(409))
        .body.error.code
    ).toBe("VARIANT_UNAVAILABLE")
  })

  it("cập nhật số lượng tuyệt đối và chỉ trên dòng của chính người mua", async () => {
    await add("1000", 1).expect(200)
    const updated = await call("patch", "/items/1000")
      .send({ quantity: 3 })
      .expect(200)
    expect(updated.body.groups[0].items[0]).toMatchObject({
      quantity: 3,
      price: "4500000",
      lineTotal: "13500000",
    })
    expect(
      (await call("patch", "/items/1000").send({ quantity: 4 }).expect(409))
        .body.error.code
    ).toBe("INSUFFICIENT_STOCK")
    expect(
      (await call("patch", "/items/1010").send({ quantity: 1 }).expect(404))
        .body.error.code
    ).toBe("CART_ITEM_NOT_FOUND")
  })

  it("đổi biến thể cùng sản phẩm và gộp vào dòng sẵn có", async () => {
    await add("1000", 2).expect(200)
    await add("1002", 1).expect(200)
    setAddedAt(1000n, "2026-01-01T00:00:00.000Z")
    expect(
      (
        await call("patch", "/items/1000")
          .send({ variantId: "1010" })
          .expect(404)
      ).body.error.code
    ).toBe("VARIANT_NOT_FOUND")
    expect(
      (
        await call("patch", "/items/1000")
          .send({ variantId: "1001" })
          .expect(409)
      ).body.error.code
    ).toBe("VARIANT_UNAVAILABLE")
    const merged = await call("patch", "/items/1000")
      .send({ variantId: "1002", quantity: 3 })
      .expect(200)
    expect(merged.body.groups[0].items).toEqual([
      expect.objectContaining({
        itemId: "1002",
        quantity: 4,
        price: "6000000",
        lineTotal: "24000000",
      }),
    ])
    await call("patch", "/items/1000").send({ quantity: 1 }).expect(404)
    const moved = await call("patch", "/items/1002")
      .send({ variantId: "1000", quantity: 2 })
      .expect(200)
    expect(moved.body.groups[0].items).toEqual([
      expect.objectContaining({ itemId: "1000", quantity: 2 }),
    ])
    expect(
      (
        await call("patch", "/items/1000")
          .send({ variantId: "1002", quantity: 11 })
          .expect(409)
      ).body.error.code
    ).toBe("INSUFFICIENT_STOCK")
  })

  it("xóa dòng, bỏ nhóm rỗng và không ảnh hưởng giỏ người khác", async () => {
    await add("1000", 1).expect(200)
    await add("1010", 1, "101").expect(200)
    const { body } = await call("delete", "/items/1010").expect(200)
    expect(
      body.groups.map((group: { storeId: string }) => group.storeId)
    ).toEqual(["10"])
    expect(
      (await call("delete", "/items/1010").expect(404)).body.error.code
    ).toBe("CART_ITEM_NOT_FOUND")
    expect(
      (await call("get", "", other).expect(200)).body.groups[0].items[0].itemId
    ).toBe("1010")
  })
})
