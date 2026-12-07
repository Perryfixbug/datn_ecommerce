import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import type { z } from "zod"
import type {
  CatalogSearchSuggestKeywordsResponse,
  PublicProductsGetProductDetailResponse,
  PublicProductsGetVariantQuoteResponse,
  PublicProductsListProductsResponse,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import type { Prisma } from "../../../generated/prisma/client.js"
import { normalizeCode, requireCode } from "../../common/public-code.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { provinces } from "../buyer-account/buyer-locations.js"
import {
  fingerprint,
  lineTotal,
  normalizeText,
  paginate,
  publicProductWhere,
  publicStoreWhere,
  relevanceScore,
  responseRate,
  roundRating,
  unitPriceFor,
  wholesaleTiers,
  type Direction,
} from "./catalog-rules.js"

export type ProductPage = z.infer<typeof PublicProductsListProductsResponse>
export type ProductCard = ProductPage["items"][number]
type ProductDetail = z.infer<typeof PublicProductsGetProductDetailResponse>
type VariantQuote = z.infer<typeof PublicProductsGetVariantQuoteResponse>
type Sort = "relevance" | "priceAsc" | "priceDesc" | "newest"
type StockFilter = "ConHang" | "HetHang" | "TatCa"

export type ProductListInput = {
  q?: string
  storeId?: bigint
  shopCategoryIds?: bigint[]
  categoryId?: string
  provinceCode?: string
  minPrice?: string
  maxPrice?: string
  stockStatus: StockFilter
  /** Điểm trung bình tối thiểu (1–5); sản phẩm chưa có đánh giá bị loại. */
  minRating?: number
  /** "true": kèm số đếm theo danh mục sàn và mức sao cho bộ lọc. */
  facets?: "true" | "false"
  sort: Sort
  cursor?: string
  limit: number
}

type ProductDetails = {
  imageUrls?: string[]
  tags?: string[]
  specifications?: { name: string; value: string }[]
}

const liveVariants = { where: { deletedAt: null } } as const
const inStockVariant = { deletedAt: null, tonKho: { gt: 0 } }

const cardSelect = {
  idSanPham: true,
  maSanPham: true,
  tenSanPham: true,
  anh: true,
  details: true,
  idCuaHang: true,
  cuaHang: { select: { tenShop: true, maShop: true, tinh: true } },
  danhSachBienThe: {
    ...liveVariants,
    select: { gia: true, tonKho: true },
  },
} satisfies Prisma.SanPhamSelect

function productMissing(): never {
  throw new NotFoundException({
    code: "PRODUCT_NOT_FOUND",
    message: "Không tìm thấy sản phẩm",
  })
}

function invalid(message: string): never {
  throw new BadRequestException({ code: "VALIDATION_ERROR", message })
}

function details(value: unknown): ProductDetails {
  return typeof value === "object" && value !== null
    ? (value as ProductDetails)
    : {}
}

function priceRange(variants: { gia: Prisma.Decimal; tonKho: number }[]) {
  const prices = variants.map((item) => BigInt(item.gia.toFixed(0)))
  const min = prices.reduce<bigint | undefined>(
    (low, price) => (low === undefined || price < low ? price : low),
    undefined
  )
  const max = prices.reduce<bigint | undefined>(
    (high, price) => (high === undefined || price > high ? price : high),
    undefined
  )
  return {
    min: min ?? 0n,
    max: max ?? 0n,
    stock: variants.reduce((sum, item) => sum + item.tonKho, 0),
  }
}

/** Mã tỉnh trong danh mục 34 đơn vị → tên; mã ngoài danh mục là lỗi validation (C-016). */
function provinceName(code: string) {
  return (
    provinces().find((item) => item.code === code)?.name ??
    invalid("Mã tỉnh/thành không thuộc danh mục 34 đơn vị cấp tỉnh")
  )
}

/** Lọc tỉnh theo maTinh; bản ghi cũ chưa có maTinh thì so tên tỉnh đã lưu. */
export function provinceWhere(code: string): Prisma.CuaHangWhereInput {
  const name = provinceName(code)
  return { OR: [{ maTinh: code }, { maTinh: null, tinh: name }] }
}

@Injectable()
export class ShopCatalogService {
  constructor(private readonly db: PrismaService) {}

  /**
   * Danh sách sản phẩm công khai dùng chung cho /products, /search và
   * /stores/{id}/products. Điều kiện công khai, danh mục, tỉnh và gian hàng lọc
   * trong DB; giá thấp nhất, tồn kho, độ liên quan và thứ tự tính trong bộ nhớ vì
   * Prisma không sắp theo giá nhỏ nhất của quan hệ. Phù hợp quy mô hiện tại; khi
   * dữ liệu lớn cần chuyển sang SQL/cột tổng hợp mà không đổi hợp đồng.
   */
  async listProducts(input: ProductListInput): Promise<ProductPage> {
    if (
      input.minPrice !== undefined &&
      input.maxPrice !== undefined &&
      BigInt(input.minPrice) > BigInt(input.maxPrice)
    )
      throw new BadRequestException({
        code: "INVALID_PRICE_RANGE",
        message: "Giá thấp nhất phải nhỏ hơn hoặc bằng giá cao nhất",
      })
    if (input.sort === "relevance" && !input.q)
      invalid("Chỉ sắp xếp theo độ liên quan khi có từ khóa")
    const store: Prisma.CuaHangWhereInput = {
      ...publicStoreWhere,
      ...(input.provinceCode ? provinceWhere(input.provinceCode) : {}),
    }
    // facets chỉ thêm số đếm, không đổi kết quả: bỏ khỏi dấu vân tay để cursor
    // của trang đầu (có facets) dùng tiếp được cho các trang sau.
    const { cursor, limit, facets, ...scope } = input
    const wantFacets = facets === "true"
    const print = fingerprint({
      ...scope,
      q: input.q === undefined ? undefined : normalizeText(input.q),
      storeId: input.storeId?.toString(),
      shopCategoryIds: input.shopCategoryIds?.map(String),
    })
    const where: Prisma.SanPhamWhereInput = {
      ...publicProductWhere,
      cuaHang: store,
      idCuaHang: input.storeId,
    }
    const branch = input.categoryId
      ? new Set(await this.categoryBranch(BigInt(input.categoryId)))
      : null
    // Số đếm theo danh mục áp mọi bộ lọc trừ danh mục, nên khi cần facets thì
    // lọc danh mục trong bộ nhớ thay vì trong DB.
    if (branch && !wantFacets) where.idDanhMuc = { in: [...branch] }
    if (input.shopCategoryIds)
      where.danhSachChiTietDanhMuc = {
        some: { idDanhMucShop: { in: input.shopCategoryIds } },
      }
    const rows = await this.db.sanPham.findMany({
      where,
      select: {
        idSanPham: true,
        idDanhMuc: true,
        tenSanPham: true,
        createdAt: true,
        danhSachBienThe: {
          ...liveVariants,
          select: { gia: true, tonKho: true },
        },
      },
    })
    const min =
      input.minPrice === undefined ? undefined : BigInt(input.minPrice)
    const max =
      input.maxPrice === undefined ? undefined : BigInt(input.maxPrice)
    const base = rows.flatMap((row) => {
      const range = priceRange(row.danhSachBienThe)
      if (input.stockStatus === "ConHang" && range.stock <= 0) return []
      if (input.stockStatus === "HetHang" && range.stock > 0) return []
      if (min !== undefined && range.min < min) return []
      if (max !== undefined && range.min > max) return []
      const score = input.q ? relevanceScore(row.tenSanPham, input.q) : 1
      if (score <= 0) return []
      return [{ row, range, score }]
    })
    const ratings =
      wantFacets || input.minRating !== undefined
        ? await this.reviewStats(base.map(({ row }) => row.idSanPham))
        : new Map<bigint, { ratingAverage: number | null }>()
    const meetsRating = (id: bigint, least: number | undefined) => {
      if (least === undefined) return true
      const average = ratings.get(id)?.ratingAverage
      return average != null && average >= least
    }
    const inCategory = (category: bigint) => !branch || branch.has(category)
    const ranked = base.flatMap(({ row, range, score }) => {
      if (!inCategory(row.idDanhMuc)) return []
      if (!meetsRating(row.idSanPham, input.minRating)) return []
      const key =
        input.sort === "relevance"
          ? BigInt(score)
          : input.sort === "newest"
            ? BigInt(row.createdAt.getTime())
            : range.min
      return [{ id: row.idSanPham, key }]
    })
    const direction: Direction = input.sort === "priceAsc" ? "asc" : "desc"
    const result = paginate(ranked, direction, print, limit, cursor)
    return {
      nextCursor: result.nextCursor,
      total: result.total,
      items: await this.cards(result.page.map((item) => item.id)),
      ...(wantFacets && {
        facets: {
          categories: await this.categoryFacets(
            base
              .filter(({ row }) => meetsRating(row.idSanPham, input.minRating))
              .map(({ row }) => row.idDanhMuc)
          ),
          ratings: [5, 4, 3, 2, 1].map((least) => ({
            minRating: least,
            count: base.filter(
              ({ row }) =>
                inCategory(row.idDanhMuc) && meetsRating(row.idSanPham, least)
            ).length,
          })),
        },
      }),
    }
  }

  /** Số sản phẩm theo danh mục sàn, cộng dồn lên các danh mục cha. */
  private async categoryFacets(categoryOfEach: bigint[]) {
    if (!categoryOfEach.length) return []
    const rows = await this.db.danhMuc.findMany({
      select: { idDanhMuc: true, idDanhMucCha: true },
    })
    const parentOf = new Map(
      rows.map((row) => [row.idDanhMuc, row.idDanhMucCha])
    )
    const counts = new Map<bigint, number>()
    for (const category of categoryOfEach) {
      const seen = new Set<bigint>()
      // Chặn vòng lặp khi dữ liệu cha-con lỗi.
      for (
        let node: bigint | null | undefined = category;
        node != null && !seen.has(node);
        node = parentOf.get(node)
      ) {
        seen.add(node)
        counts.set(node, (counts.get(node) ?? 0) + 1)
      }
    }
    return [...counts].map(([id, count]) => ({
      categoryId: id.toString(),
      count,
    }))
  }

  /** Thẻ sản phẩm theo đúng thứ tự ids; id không còn công khai bị bỏ qua. */
  async cards(ids: bigint[]): Promise<ProductCard[]> {
    if (!ids.length) return []
    const [rows, reviews, sold] = await Promise.all([
      this.db.sanPham.findMany({
        where: { ...publicProductWhere, idSanPham: { in: ids } },
        select: cardSelect,
      }),
      this.reviewStats(ids),
      this.soldCounts(ids),
    ])
    const byId = new Map(rows.map((row) => [row.idSanPham, row]))
    return ids.flatMap((id) => {
      const row = byId.get(id)
      if (!row) return []
      const range = priceRange(row.danhSachBienThe)
      const review = reviews.get(id)
      return [
        {
          productId: id.toString(),
          code: requireCode(row.maSanPham, "sản phẩm"),
          name: row.tenSanPham,
          image: row.anh ?? details(row.details).imageUrls?.[0] ?? null,
          price: range.min.toString(),
          maxPrice: range.max.toString(),
          inStock: range.stock > 0,
          storeId: row.idCuaHang.toString(),
          storeCode: requireCode(row.cuaHang.maShop, "gian hàng"),
          storeName: row.cuaHang.tenShop,
          provinceName: row.cuaHang.tinh,
          ratingAverage: review?.ratingAverage ?? null,
          reviewCount: review?.reviewCount ?? 0,
          soldCount: sold.get(id) ?? 0,
        },
      ]
    })
  }

  /**
   * C-014: gợi ý từ tên sản phẩm công khai còn hàng, danh mục sàn và tên gian hàng
   * công khai. So khớp bỏ dấu, không phân biệt hoa thường; ưu tiên cụm bắt đầu
   * bằng từ khóa, rồi cụm ngắn hơn.
   */
  async suggestions(
    q: string,
    limit: number
  ): Promise<z.infer<typeof CatalogSearchSuggestKeywordsResponse>> {
    const query = normalizeText(q)
    const [products, categories, stores] = await Promise.all([
      this.db.sanPham.findMany({
        where: {
          ...publicProductWhere,
          danhSachBienThe: { some: inStockVariant },
        },
        select: { tenSanPham: true },
      }),
      this.db.danhMuc.findMany({ select: { tenDanhMuc: true } }),
      this.db.cuaHang.findMany({
        where: publicStoreWhere,
        select: { tenShop: true },
      }),
    ])
    const seen = new Set<string>()
    const matches = [
      ...products.map((row) => row.tenSanPham),
      ...categories.map((row) => row.tenDanhMuc),
      ...stores.map((row) => row.tenShop),
    ].flatMap((value) => {
      const keyword = value.trim()
      const key = normalizeText(keyword)
      if (!key.includes(query) || seen.has(key)) return []
      seen.add(key)
      return [{ keyword, key, prefix: key.startsWith(query) ? 0 : 1 }]
    })
    matches.sort(
      (a, b) =>
        a.prefix - b.prefix ||
        a.key.length - b.key.length ||
        a.key.localeCompare(b.key)
    )
    return {
      items: matches.slice(0, limit).map(({ keyword }) => ({ keyword })),
    }
  }

  /** Chi tiết sản phẩm theo mã công khai trên URL; cùng điều kiện công khai với productDetail. */
  async productDetailByCode(code: string): Promise<ProductDetail> {
    const row = await this.db.sanPham.findFirst({
      where: { ...publicProductWhere, maSanPham: normalizeCode(code) },
      select: { idSanPham: true },
    })
    if (!row) productMissing()
    return this.productDetail(row.idSanPham.toString())
  }

  /** C-020: chi tiết sản phẩm công khai; mọi trường hợp không công khai trả 404 chung. */
  async productDetail(productId: string): Promise<ProductDetail> {
    const id = BigInt(productId)
    const row = await this.db.sanPham.findFirst({
      where: { ...publicProductWhere, idSanPham: id },
      select: {
        ...cardSelect,
        moTa: true,
        idDanhMuc: true,
        cuaHang: {
          select: { tenShop: true, maShop: true, tinh: true, anh: true },
        },
        danhSachBienThe: { ...liveVariants, orderBy: { idBienThe: "asc" } },
      },
    })
    if (!row) productMissing()
    const [reviews, sold, stores, breadcrumb] = await Promise.all([
      this.reviewStats([id]),
      this.soldCounts([id]),
      this.storeStats([row.idCuaHang]),
      this.breadcrumb(row.idDanhMuc),
    ])
    const data = details(row.details)
    const range = priceRange(row.danhSachBienThe)
    const store = stores.get(row.idCuaHang)
    return {
      productId: id.toString(),
      code: requireCode(row.maSanPham, "sản phẩm"),
      name: row.tenSanPham,
      description: row.moTa,
      images: data.imageUrls ?? (row.anh ? [row.anh] : []),
      store: {
        storeId: row.idCuaHang.toString(),
        code: requireCode(row.cuaHang.maShop, "gian hàng"),
        name: row.cuaHang.tenShop,
        imageUrl: row.cuaHang.anh,
        provinceName: row.cuaHang.tinh,
        ratingAverage: store?.ratingAverage ?? null,
        responseRate: store?.responseRate ?? null,
      },
      price: range.min.toString(),
      maxPrice: range.max.toString(),
      inStock: range.stock > 0,
      ratingAverage: reviews.get(id)?.ratingAverage ?? null,
      reviewCount: reviews.get(id)?.reviewCount ?? 0,
      soldCount: sold.get(id) ?? 0,
      tags: data.tags ?? [],
      specifications: data.specifications ?? [],
      breadcrumb,
      variants: row.danhSachBienThe.map((variant) => ({
        variantId: variant.idBienThe.toString(),
        name: variant.tenBienThe,
        attributes: variant.thuocTinh,
        imageUrl: variant.anh,
        price: variant.gia.toFixed(0),
        stock: variant.tonKho,
        wholesaleTiers: wholesaleTiers(variant.wholesaleTiers),
      })),
    }
  }

  /** C-022: báo giá biến thể theo số lượng; chỉ đọc, không giữ tồn. */
  async variantQuote(
    productId: string,
    variantId: string,
    quantity: number
  ): Promise<VariantQuote> {
    const variant = await this.db.bienThe.findFirst({
      where: {
        idBienThe: BigInt(variantId),
        idSanPham: BigInt(productId),
        deletedAt: null,
        sanPham: publicProductWhere,
      },
    })
    if (!variant)
      throw new NotFoundException({
        code: "VARIANT_NOT_FOUND",
        message: "Không tìm thấy biến thể của sản phẩm",
      })
    const price = variant.gia.toFixed(0)
    const tiers = wholesaleTiers(variant.wholesaleTiers)
    const unitPrice = unitPriceFor(price, tiers, quantity)
    return {
      productId,
      variantId,
      name: variant.tenBienThe,
      attributes: variant.thuocTinh,
      imageUrl: variant.anh,
      quantity,
      price,
      unitPrice,
      lineTotal: lineTotal(unitPrice, quantity),
      stock: variant.tonKho,
      available: quantity <= variant.tonKho,
      wholesaleTiers: tiers,
    }
  }

  /** Điểm, số đánh giá và tỷ lệ phản hồi R-02 của các gian hàng. */
  async storeStats(ids: bigint[]) {
    const repliedFilter = {
      some: { benGui: "CuaHang", tuDong: false },
    } satisfies Prisma.TinNhanListRelationFilter
    const buyerFilter = {
      some: { benGui: "NguoiMua", tuDong: false },
    } satisfies Prisma.TinNhanListRelationFilter
    const [reviews, asked, answered] = await Promise.all([
      this.db.danhGiaCuaHang.groupBy({
        by: ["idCuaHang"],
        where: { idCuaHang: { in: ids } },
        _avg: { soSao: true },
        _count: { _all: true },
      }),
      this.db.cuocTroChuyen.groupBy({
        by: ["idCuaHang"],
        where: { idCuaHang: { in: ids }, danhSachTinNhan: buyerFilter },
        _count: { _all: true },
      }),
      this.db.cuocTroChuyen.groupBy({
        by: ["idCuaHang"],
        where: {
          idCuaHang: { in: ids },
          AND: [
            { danhSachTinNhan: buyerFilter },
            { danhSachTinNhan: repliedFilter },
          ],
        },
        _count: { _all: true },
      }),
    ])
    return new Map(
      ids.map((id) => {
        const review = reviews.find((row) => row.idCuaHang === id)
        return [
          id,
          {
            ratingAverage: roundRating(review?._avg.soSao),
            reviewCount: review?._count._all ?? 0,
            responseRate: responseRate(
              answered.find((row) => row.idCuaHang === id)?._count._all ?? 0,
              asked.find((row) => row.idCuaHang === id)?._count._all ?? 0
            ),
          },
        ] as const
      })
    )
  }

  /** Danh mục sàn và toàn bộ danh mục con (bao gồm chính nó). */
  private async categoryBranch(root: bigint) {
    const rows = await this.db.danhMuc.findMany({
      select: { idDanhMuc: true, idDanhMucCha: true },
    })
    const branch = new Set<bigint>()
    if (!rows.some((row) => row.idDanhMuc === root)) return []
    branch.add(root)
    for (const parent of branch)
      for (const row of rows)
        if (row.idDanhMucCha === parent) branch.add(row.idDanhMuc)
    return [...branch]
  }

  /** Breadcrumb chỉ gồm danh mục sàn từ gốc tới danh mục của sản phẩm (R-23). */
  private async breadcrumb(categoryId: bigint) {
    const rows = await this.db.danhMuc.findMany({
      select: { idDanhMuc: true, idDanhMucCha: true, tenDanhMuc: true },
    })
    const byId = new Map(rows.map((row) => [row.idDanhMuc, row]))
    const path: { categoryId: string; name: string }[] = []
    const visited = new Set<bigint>()
    for (
      let node = byId.get(categoryId);
      node && !visited.has(node.idDanhMuc);
      node =
        node.idDanhMucCha === null ? undefined : byId.get(node.idDanhMucCha)
    ) {
      visited.add(node.idDanhMuc)
      path.unshift({
        categoryId: node.idDanhMuc.toString(),
        name: node.tenDanhMuc,
      })
    }
    return path
  }

  // Đánh giá lưu theo biến thể (R-25): cộng dồn theo biến thể rồi gộp về sản phẩm.
  private async reviewStats(ids: bigint[]) {
    const variants = await this.db.bienThe.findMany({
      where: { idSanPham: { in: ids } },
      select: { idBienThe: true, idSanPham: true },
    })
    const productOf = new Map(
      variants.map((row) => [row.idBienThe, row.idSanPham])
    )
    const rows = variants.length
      ? await this.db.danhGia.groupBy({
          by: ["idBienThe"],
          where: { idBienThe: { in: [...productOf.keys()] } },
          _sum: { soSao: true },
          _count: { _all: true },
        })
      : []
    const totals = new Map<bigint, { sum: number; count: number }>()
    for (const row of rows) {
      const product = productOf.get(row.idBienThe)!
      const total = totals.get(product) ?? { sum: 0, count: 0 }
      total.sum += row._sum.soSao ?? 0
      total.count += row._count._all
      totals.set(product, total)
    }
    return new Map(
      [...totals].map(([product, total]) => [
        product,
        {
          ratingAverage: roundRating(total.sum / total.count),
          reviewCount: total.count,
        },
      ])
    )
  }

  /** Tổng số lượng đã bán từ đơn shop đã nhận (Hoàn thành, R-19). */
  private async soldCounts(ids: bigint[]) {
    const lines = await this.db.chiTietDonHang.groupBy({
      by: ["idBienThe"],
      where: {
        bienThe: { idSanPham: { in: ids } },
        donHangRieng: { trangThaiDon: "DaNhan" },
      },
      _sum: { soLuong: true },
    })
    const sold = new Map<bigint, number>()
    if (!lines.length) return sold
    const variants = await this.db.bienThe.findMany({
      where: { idBienThe: { in: lines.map((line) => line.idBienThe) } },
      select: { idBienThe: true, idSanPham: true },
    })
    for (const line of lines) {
      const product = variants.find(
        (variant) => variant.idBienThe === line.idBienThe
      )?.idSanPham
      if (product !== undefined)
        sold.set(product, (sold.get(product) ?? 0) + (line._sum.soLuong ?? 0))
    }
    return sold
  }
}
