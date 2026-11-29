import "reflect-metadata"
import { SellerCatalogService } from "../src/modules/seller-account/seller-catalog.service.js"
import type { PrismaService } from "../src/infrastructure/database/prisma.service.js"

it("xóa nhánh danh mục, gỡ liên kết và cấu hình hiển thị trong cùng giao dịch", async () => {
  const shop = { trangThai: "HoatDong", danhMucHienThi: ["11", "12", "13"] }
  const categories = [
    { idDanhMucShop: 11n, idDanhMucShopCha: null },
    { idDanhMucShop: 12n, idDanhMucShopCha: 11n },
    { idDanhMucShop: 13n, idDanhMucShopCha: null },
  ]
  const productLinks = [
    { category: 11n, product: 91n },
    { category: 12n, product: 91n },
    { category: 13n, product: 92n },
  ]
  const calls: string[] = []
  type Branch = {
    where: { idCuaHang: bigint; idDanhMucShop: { in: bigint[] } }
  }
  const db = {
    cuaHang: {
      findFirst: async ({
        where,
      }: {
        where: { idCuaHang: bigint; idNguoiBan: bigint }
      }) => (where.idCuaHang === 10n && where.idNguoiBan === 20n ? shop : null),
      update: async ({ data }: { data: { danhMucHienThi: string[] } }) => {
        calls.push("appearance")
        shop.danhMucHienThi = data.danhMucHienThi
      },
    },
    danhMucShop: {
      findFirst: async ({ where }: { where: { idDanhMucShop: bigint } }) =>
        categories.find(
          (category) => category.idDanhMucShop === where.idDanhMucShop
        ),
      findMany: async () => categories,
      deleteMany: async ({ where }: Branch) => {
        expect(where.idCuaHang).toBe(10n)
        calls.push("categories")
        return { count: where.idDanhMucShop.in.length }
      },
    },
    chiTietDanhMuc: {
      deleteMany: async ({ where }: Branch) => {
        expect(where.idCuaHang).toBe(10n)
        calls.push("links")
        const kept = productLinks.filter(
          (link) => !where.idDanhMucShop.in.includes(link.category)
        )
        productLinks.splice(0, productLinks.length, ...kept)
      },
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(db),
  }
  const catalog = new SellerCatalogService(db as unknown as PrismaService)
  await expect(catalog.remove(10n, 21n, 11n)).rejects.toMatchObject({
    status: 404,
  })
  expect(calls).toEqual([])
  await catalog.remove(10n, 20n, 11n)
  expect(calls).toEqual(["links", "categories", "appearance"])
  expect(productLinks).toEqual([{ category: 13n, product: 92n }])
  expect(shop.danhMucHienThi).toEqual(["13"])
})
