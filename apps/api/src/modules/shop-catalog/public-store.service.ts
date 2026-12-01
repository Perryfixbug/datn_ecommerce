import { Injectable, NotFoundException } from "@nestjs/common"
import type { z } from "zod"
import type {
  CatalogSearchSearchStoresResponse,
  PublicStoresGetPublicStoreResponse,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import type { Prisma } from "../../../generated/prisma/client.js"
import { normalizeCode, requireCode } from "../../common/public-code.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import {
  fingerprint,
  normalizeText,
  paginate,
  publicProductWhere,
  publicStoreWhere,
  relevanceScore,
} from "./catalog-rules.js"
import {
  provinceWhere,
  ShopCatalogService,
  type ProductListInput,
  type ProductPage,
} from "./shop-catalog.service.js"

type PublicStore = z.infer<typeof PublicStoresGetPublicStoreResponse>
type StorePage = z.infer<typeof CatalogSearchSearchStoresResponse>
type Appearance = {
  coverTemplate?: string | null
  coverImageUrl?: string | null
  bannerUrls?: string[]
  featuredProductIds?: string[]
}

function storeMissing(): never {
  throw new NotFoundException({
    code: "STORE_NOT_FOUND",
    message: "Không tìm thấy cửa hàng",
  })
}

function appearance(value: unknown): Appearance {
  return typeof value === "object" && value !== null
    ? (value as Appearance)
    : {}
}

function publicAppearance(value: Appearance) {
  return {
    coverTemplate: value.coverTemplate ?? null,
    coverImageUrl: value.coverImageUrl ?? null,
    bannerUrls: value.bannerUrls ?? [],
  }
}

@Injectable()
export class PublicStoreService {
  constructor(
    private readonly db: PrismaService,
    private readonly catalog: ShopCatalogService
  ) {}

  /** Trang cửa hàng theo mã công khai trên URL; cùng điều kiện công khai với store. */
  async storeByCode(code: string): Promise<PublicStore> {
    const row =
      (await this.db.cuaHang.findFirst({
        where: { ...publicStoreWhere, maShop: normalizeCode(code) },
        select: { idCuaHang: true },
      })) ?? storeMissing()
    return this.store(row.idCuaHang.toString())
  }

  /** C-018: chỉ gian hàng DaXacMinh và HoatDong; còn lại 404 chung (R-23). */
  async store(storeId: string): Promise<PublicStore> {
    const id = BigInt(storeId)
    const row =
      (await this.db.cuaHang.findFirst({
        where: { ...publicStoreWhere, idCuaHang: id },
        select: {
          maShop: true,
          tenShop: true,
          anh: true,
          moTa: true,
          tinh: true,
          ngayMoCuaHang: true,
          giaoDien: true,
          danhMucHienThi: true,
        },
      })) ?? storeMissing()
    const [stats, products, categories] = await Promise.all([
      this.catalog.storeStats([id]),
      this.db.sanPham.findMany({
        where: { ...publicProductWhere, idCuaHang: id },
        select: {
          idSanPham: true,
          danhSachBienThe: {
            where: { deletedAt: null },
            select: { tonKho: true },
          },
          danhSachChiTietDanhMuc: { select: { idDanhMucShop: true } },
        },
      }),
      this.db.danhMucShop.findMany({
        where: { idCuaHang: id },
        select: {
          idDanhMucShop: true,
          idDanhMucShopCha: true,
          tenDanhMuc: true,
        },
        orderBy: [
          { idDanhMucShopCha: { sort: "asc", nulls: "first" } },
          { idDanhMucShop: "asc" },
        ],
      }),
    ])
    const inStock = new Set(
      products
        .filter((product) =>
          product.danhSachBienThe.some((variant) => variant.tonKho > 0)
        )
        .map((product) => product.idSanPham)
    )
    const counts = new Map<bigint, number>()
    for (const product of products)
      if (inStock.has(product.idSanPham))
        for (const link of product.danhSachChiTietDanhMuc)
          counts.set(
            link.idDanhMucShop,
            (counts.get(link.idDanhMucShop) ?? 0) + 1
          )
    const config = appearance(row.giaoDien) as {
      desktop?: unknown
      mobile?: unknown
    }
    const desktop = appearance(config.desktop)
    const mobile = appearance(config.mobile)
    // Một danh sách nổi bật trong hợp đồng: ưu tiên cấu hình desktop, rỗng thì dùng mobile.
    const featuredIds = (
      desktop.featuredProductIds?.length
        ? desktop.featuredProductIds
        : (mobile.featuredProductIds ?? [])
    )
      .filter((value) => /^[1-9][0-9]{0,18}$/.test(value))
      .map(BigInt)
      .filter((value) => inStock.has(value))
      .slice(0, 4)
    const stat = stats.get(id)
    const categoryIds = new Set(
      categories.map((category) => category.idDanhMucShop.toString())
    )
    return {
      storeId,
      code: requireCode(row.maShop, "gian hàng"),
      name: row.tenShop,
      imageUrl: row.anh,
      description: row.moTa,
      provinceName: row.tinh,
      openedOn: row.ngayMoCuaHang.toISOString().slice(0, 10),
      ratingAverage: stat?.ratingAverage ?? null,
      reviewCount: stat?.reviewCount ?? 0,
      responseRate: stat?.responseRate ?? null,
      productCount: products.length,
      desktop: publicAppearance(desktop),
      mobile: publicAppearance(mobile),
      featuredProducts: await this.catalog.cards(featuredIds),
      categories: categories.map((category) => ({
        categoryId: category.idDanhMucShop.toString(),
        parentId: category.idDanhMucShopCha?.toString() ?? null,
        name: category.tenDanhMuc,
        productCount: counts.get(category.idDanhMucShop) ?? 0,
      })),
      featuredCategoryIds: row.danhMucHienThi.filter((value) =>
        categoryIds.has(value)
      ),
    }
  }

  /** C-018, C-019: sản phẩm của gian hàng công khai; danh mục cấp 1 gồm cả danh mục con. */
  async products(
    storeId: string,
    shopCategoryId: string | undefined,
    input: Omit<ProductListInput, "storeId" | "shopCategoryIds" | "q">
  ): Promise<ProductPage> {
    const id = BigInt(storeId)
    if (
      !(await this.db.cuaHang.findFirst({
        where: { ...publicStoreWhere, idCuaHang: id },
        select: { idCuaHang: true },
      }))
    )
      storeMissing()
    let shopCategoryIds: bigint[] | undefined
    if (shopCategoryId) {
      const category = BigInt(shopCategoryId)
      const rows = await this.db.danhMucShop.findMany({
        where: {
          idCuaHang: id,
          OR: [{ idDanhMucShop: category }, { idDanhMucShopCha: category }],
        },
        select: { idDanhMucShop: true },
      })
      if (!rows.some((row) => row.idDanhMucShop === category))
        throw new NotFoundException({
          code: "SHOP_CATEGORY_NOT_FOUND",
          message: "Danh mục không thuộc cửa hàng",
        })
      shopCategoryIds = rows.map((row) => row.idDanhMucShop)
    }
    return this.catalog.listProducts({ ...input, storeId: id, shopCategoryIds })
  }

  /** C-015: tìm gian hàng công khai theo tên (bỏ dấu), liên quan nhất trước, storeId giảm dần. */
  async search(input: {
    q: string
    provinceCode?: string
    cursor?: string
    limit: number
  }): Promise<StorePage> {
    const where: Prisma.CuaHangWhereInput = {
      ...publicStoreWhere,
      ...(input.provinceCode ? provinceWhere(input.provinceCode) : {}),
    }
    const print = fingerprint({
      scope: "stores",
      q: normalizeText(input.q),
      provinceCode: input.provinceCode,
    })
    const rows = await this.db.cuaHang.findMany({
      where,
      select: { idCuaHang: true, tenShop: true },
    })
    const ranked = rows.flatMap((row) => {
      const score = relevanceScore(row.tenShop, input.q)
      return score > 0 ? [{ id: row.idCuaHang, key: BigInt(score) }] : []
    })
    const result = paginate(ranked, "desc", print, input.limit, input.cursor)
    const ids = result.page.map((item) => item.id)
    if (!ids.length)
      return { nextCursor: result.nextCursor, total: result.total, items: [] }
    const [stores, stats, counts] = await Promise.all([
      this.db.cuaHang.findMany({
        where: { idCuaHang: { in: ids } },
        select: {
          idCuaHang: true,
          maShop: true,
          tenShop: true,
          anh: true,
          tinh: true,
        },
      }),
      this.catalog.storeStats(ids),
      this.db.sanPham.groupBy({
        by: ["idCuaHang"],
        where: { ...publicProductWhere, idCuaHang: { in: ids } },
        _count: { _all: true },
      }),
    ])
    return {
      nextCursor: result.nextCursor,
      total: result.total,
      items: ids.flatMap((id) => {
        const store = stores.find((row) => row.idCuaHang === id)
        if (!store) return []
        const stat = stats.get(id)
        return [
          {
            storeId: id.toString(),
            code: requireCode(store.maShop, "gian hàng"),
            name: store.tenShop,
            imageUrl: store.anh,
            provinceName: store.tinh,
            ratingAverage: stat?.ratingAverage ?? null,
            reviewCount: stat?.reviewCount ?? 0,
            responseRate: stat?.responseRate ?? null,
            productCount:
              counts.find((row) => row.idCuaHang === id)?._count._all ?? 0,
          },
        ]
      }),
    }
  }
}
