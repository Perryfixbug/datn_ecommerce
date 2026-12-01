import "reflect-metadata"
import type { INestApplication } from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import { Test } from "@nestjs/testing"
import request from "supertest"
import { ApiExceptionFilter } from "../src/common/filters/api-exception.filter.js"
import { PrismaService } from "../src/infrastructure/database/prisma.service.js"
import { RedisService } from "../src/infrastructure/redis/redis.service.js"
import { AccessTokenGuard } from "../src/modules/auth/access-token.guard.js"
import { JwtService } from "../src/modules/auth/jwt.service.js"
import { SellerCatalogController } from "../src/modules/seller-account/seller-catalog.controller.js"
import { SellerCatalogService } from "../src/modules/seller-account/seller-catalog.service.js"

type Category = {
  idDanhMucShop: bigint
  idCuaHang: bigint
  idDanhMucShopCha: bigint | null
  tenDanhMuc: string
}
type CategoryWhere = {
  idCuaHang: bigint
  idDanhMucShop?: bigint | { not?: bigint; in?: bigint[] }
  idDanhMucShopCha?: bigint | null
  tenDanhMuc?: { equals: string; mode?: string }
}
type Link = { idCuaHang: bigint; idDanhMucShop: bigint; idSanPham: bigint }

describe("HTTP danh mục riêng của cửa hàng", () => {
  let app: INestApplication
  let seller: string
  let buyer: string
  let rows: Category[]
  let links: Link[]
  let status: string
  let featured: string[]
  const products = [
    { idSanPham: 91n, idCuaHang: 10n, deletedAt: null },
    { idSanPham: 92n, idCuaHang: 10n, deletedAt: null },
    { idSanPham: 93n, idCuaHang: 20n, deletedAt: null },
    { idSanPham: 94n, idCuaHang: 10n, deletedAt: new Date() },
  ]

  function select(where: CategoryWhere) {
    const id = where.idDanhMucShop
    return rows.filter(
      (row) =>
        row.idCuaHang === where.idCuaHang &&
        (typeof id === "bigint"
          ? row.idDanhMucShop === id
          : (!id?.in || id.in.includes(row.idDanhMucShop)) &&
            row.idDanhMucShop !== id?.not) &&
        (where.idDanhMucShopCha === undefined ||
          row.idDanhMucShopCha === where.idDanhMucShopCha) &&
        (!where.tenDanhMuc ||
          (where.tenDanhMuc.mode === "insensitive"
            ? row.tenDanhMuc.toLowerCase() ===
              where.tenDanhMuc.equals.toLowerCase()
            : row.tenDanhMuc === where.tenDanhMuc.equals))
    )
  }

  function withCount(row: Category) {
    return {
      ...row,
      danhSachChiTietDanhMuc: links
        .filter(
          (link) =>
            link.idDanhMucShop === row.idDanhMucShop &&
            products.some(
              (product) =>
                product.idSanPham === link.idSanPham && !product.deletedAt
            )
        )
        .map((link) => ({ idSanPham: link.idSanPham }))
        .sort((a, b) => Number(a.idSanPham - b.idSanPham)),
    }
  }
  const inCategory = (link: Link, where: CategoryWhere) => {
    const id = where.idDanhMucShop
    return (
      link.idCuaHang === where.idCuaHang &&
      (typeof id === "bigint"
        ? link.idDanhMucShop === id
        : !!id?.in?.includes(link.idDanhMucShop))
    )
  }

  const db = {
    nguoiDung: {
      findUnique: async ({ where }: { where: { idNguoiDung: bigint } }) => ({
        vaiTro: where.idNguoiDung === 1n ? "NguoiMua" : "NguoiBan",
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
        where.idNguoiBan === 2n && [10n, 30n].includes(where.idCuaHang)
          ? { trangThai: status, danhMucHienThi: featured }
          : null,
      update: async ({ data }: { data: { danhMucHienThi: string[] } }) => {
        featured = data.danhMucHienThi
      },
    },
    danhMucShop: {
      findMany: async ({ where }: { where: CategoryWhere }) =>
        select(where).map(withCount),
      findFirst: async ({ where }: { where: CategoryWhere }) => {
        const row = select(where)[0]
        return row && withCount(row)
      },
      create: async ({ data }: { data: Category }) => {
        rows.push(data)
        return data
      },
      update: async ({
        where,
        data,
      }: {
        where: CategoryWhere
        data: Partial<Category>
      }) => Object.assign(select(where)[0]!, data),
      deleteMany: async ({ where }: { where: CategoryWhere }) => {
        const branch = new Set(select(where))
        if (
          links.some((link) =>
            [...branch].some(
              (category) => category.idDanhMucShop === link.idDanhMucShop
            )
          )
        )
          throw new Error("Liên kết phải được xóa trước danh mục")
        rows = rows.filter((row) => !branch.has(row))
      },
    },
    sanPham: {
      count: async ({
        where,
      }: {
        where: {
          idCuaHang: bigint
          idSanPham: { in: bigint[] }
          deletedAt: null
        }
      }) =>
        products.filter(
          (product) =>
            product.idCuaHang === where.idCuaHang &&
            product.deletedAt === where.deletedAt &&
            where.idSanPham.in.includes(product.idSanPham)
        ).length,
    },
    chiTietDanhMuc: {
      findMany: async ({ where }: { where: CategoryWhere }) =>
        links.filter((link) => inCategory(link, where)),
      createMany: async ({
        data,
        skipDuplicates,
      }: {
        data: Link[]
        skipDuplicates?: boolean
      }) => {
        for (const row of data) {
          const exists = links.some(
            (link) =>
              link.idSanPham === row.idSanPham &&
              link.idDanhMucShop === row.idDanhMucShop
          )
          if (exists && !skipDuplicates) throw new Error("Trùng khóa chính")
          if (!exists) links.push(row)
        }
      },
      deleteMany: async ({
        where,
      }: {
        where: CategoryWhere & { idSanPham?: { notIn: bigint[] } }
      }) => {
        links = links.filter(
          (link) =>
            !inCategory(link, where) ||
            (where.idSanPham !== undefined &&
              where.idSanPham.notIn.includes(link.idSanPham))
        )
      },
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(db),
  }

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [SellerCatalogController],
      providers: [
        SellerCatalogService,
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
            JWT_SECRET: "test-only-secret-for-seller-catalog-tests",
          }),
        },
      ],
    }).compile()
    app = module.createNestApplication()
    app.setGlobalPrefix("api/v1")
    app.useGlobalFilters(new ApiExceptionFilter())
    await app.init()
    const jwt = module.get(JwtService)
    seller = await jwt.signAccessToken({
      id: "2",
      role: "NguoiBan",
      name: "Seller",
      email: "seller@example.test",
    })
    buyer = await jwt.signAccessToken({
      id: "1",
      role: "NguoiMua",
      name: "Buyer",
      email: "buyer@example.test",
    })
  })
  afterAll(async () => app?.close())
  beforeEach(() => {
    status = "HoatDong"
    featured = ["11", "12", "13"]
    rows = [
      {
        idDanhMucShop: 11n,
        idCuaHang: 10n,
        idDanhMucShopCha: null,
        tenDanhMuc: "Ghế",
      },
      {
        idDanhMucShop: 12n,
        idCuaHang: 10n,
        idDanhMucShopCha: 11n,
        tenDanhMuc: "Ghế gỗ",
      },
      {
        idDanhMucShop: 13n,
        idCuaHang: 10n,
        idDanhMucShopCha: null,
        tenDanhMuc: "Bàn",
      },
      {
        idDanhMucShop: 21n,
        idCuaHang: 20n,
        idDanhMucShopCha: null,
        tenDanhMuc: "Ngoài shop",
      },
    ]
    links = [
      { idCuaHang: 10n, idDanhMucShop: 11n, idSanPham: 91n },
      { idCuaHang: 10n, idDanhMucShop: 11n, idSanPham: 94n },
      { idCuaHang: 10n, idDanhMucShop: 12n, idSanPham: 91n },
      { idCuaHang: 10n, idDanhMucShop: 13n, idSanPham: 92n },
    ]
  })

  const path = (id = "10") =>
    "/api/v1/seller/stores/" + id + "/catalog/categories"
  const get = (id = "10", token = seller) =>
    request(app.getHttpServer()).get(path(id)).auth(token, { type: "bearer" })
  const post = (body: object) =>
    request(app.getHttpServer())
      .post(path())
      .auth(seller, { type: "bearer" })
      .send(body)
  const patch = (id: string, body: object) =>
    request(app.getHttpServer())
      .patch(path() + "/" + id)
      .auth(seller, { type: "bearer" })
      .send(body)

  it("chỉ liệt kê danh mục của cửa hàng sở hữu và đếm liên kết sản phẩm đang tồn tại", async () => {
    await request(app.getHttpServer()).get(path()).expect(401)
    await get("10", buyer).expect(403)
    await get("20").expect(404)
    await get("30").expect(200, { items: [] })
    const response = await get().expect(200)
    expect(response.body.items).toHaveLength(3)
    expect(response.body.items).toEqual(
      expect.arrayContaining([
        {
          categoryId: "11",
          name: "Ghế",
          parentId: null,
          productCount: 1,
          productIds: ["91"],
        },
        {
          categoryId: "12",
          name: "Ghế gỗ",
          parentId: "11",
          productCount: 1,
          productIds: ["91"],
        },
      ])
    )
  })

  it("tạo danh mục cấp hai và chặn tên trùng, cấp ba hoặc dữ liệu ngoài cửa hàng", async () => {
    await post({ name: "   " }).expect(400)
    await post({ name: " gHế " }).expect(409)
    await post({ name: "Cấp ba", parentId: "12" }).expect(400)
    await post({ name: "Sai cha", parentId: "21" }).expect(400)
    await post({ name: "Sai sản phẩm", productIds: ["93"] }).expect(400)
    await post({ name: "Sản phẩm xóa mềm", productIds: ["94"] }).expect(400)
    expect(rows).toHaveLength(4)
    const created = await post({
      name: " Ngoài trời ",
      parentId: "11",
      productIds: ["92"],
    }).expect(201)
    expect(created.body).toMatchObject({
      name: "Ngoài trời",
      parentId: "11",
      productCount: 1,
      productIds: ["92"],
    })
    // Sản phẩm của danh mục con mới cũng được gắn vào danh mục cha 11.
    expect(
      links.filter((link) => link.idDanhMucShop === 11n).map((l) => l.idSanPham)
    ).toEqual([91n, 94n, 92n])
  })

  it("sửa tên, chuyển cấp và thay liên kết trong đúng phạm vi", async () => {
    await patch("21", { name: "Sai shop" }).expect(404)
    await patch("11", { parentId: "13" }).expect(400)
    await patch("12", { parentId: "12" }).expect(400)
    await patch("12", { name: "Bàn", parentId: null, productIds: [] }).expect(
      409
    )
    expect(
      links.some((link) => link.idDanhMucShop === 12n && link.idSanPham === 91n)
    ).toBe(true)
    const response = await patch("12", {
      parentId: null,
      name: "Ghế mới",
      productIds: ["92"],
    }).expect(200)
    expect(response.body).toEqual({
      categoryId: "12",
      parentId: null,
      name: "Ghế mới",
      productCount: 1,
      productIds: ["92"],
    })
    expect(links.filter((link) => link.idDanhMucShop === 12n)).toEqual([
      { idCuaHang: 10n, idDanhMucShop: 12n, idSanPham: 92n },
    ])
    const cleared = await patch("12", { productIds: [] }).expect(200)
    expect(cleared.body.productCount).toBe(0)
  })

  it("xóa nhánh qua HTTP, giữ danh mục anh em, sản phẩm và cấu hình hiển thị còn lại", async () => {
    const remove = (id: string) =>
      request(app.getHttpServer())
        .delete(path() + "/" + id)
        .auth(seller, { type: "bearer" })
    status = "BiKhoa"
    await remove("11").expect(409)
    expect(featured).toEqual(["11", "12", "13"])
    status = "HoatDong"
    await remove("21").expect(404)
    await remove("11").expect(204)
    expect((await get().expect(200)).body.items).toEqual([
      {
        categoryId: "13",
        parentId: null,
        name: "Bàn",
        productCount: 1,
        productIds: ["92"],
      },
    ])
    expect(featured).toEqual(["13"])
    expect(products.map((item) => item.idSanPham)).toEqual([91n, 92n, 93n, 94n])
  })
})
