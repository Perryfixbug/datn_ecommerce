import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import { randomBytes } from "node:crypto"
import type { z } from "zod"
import type {
  ProductsAddVariantBody,
  ProductsCreateBody,
  ProductsListQueryParams,
  ProductsSetWholesalePricesBody,
  ProductsUpdateBody,
  ProductsUpdateVariantBody,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { Prisma } from "../../../generated/prisma/client.js"
import { displayCode } from "../../common/public-code.js"
import { storeId as parseId } from "../../common/store-id.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { labelled, mediaPaths } from "../../common/media-path.js"
import {
  type MediaMove,
  type MediaResolver,
  MediaService,
} from "../media/media.service.js"

type Input = z.infer<typeof ProductsCreateBody>
type Update = z.infer<typeof ProductsUpdateBody>
type VariantInput = z.infer<typeof ProductsAddVariantBody>
type VariantUpdate = z.infer<typeof ProductsUpdateVariantBody>
type Query = z.infer<typeof ProductsListQueryParams>
type WholesaleInput = z.infer<typeof ProductsSetWholesalePricesBody>
type WholesaleTier = WholesaleInput["tiers"][number]
type ProductDetails = Pick<Input, "imageUrls" | "tags" | "specifications">

const include = {
  danhSachBienThe: {
    where: { deletedAt: null },
    orderBy: { idBienThe: "asc" },
  },
  danhSachChiTietDanhMuc: { select: { idDanhMucShop: true } },
} satisfies Prisma.SanPhamInclude
type ProductRow = Prisma.SanPhamGetPayload<{ include: typeof include }>
type VariantRow = ProductRow["danhSachBienThe"][number]

function nextId() {
  return (randomBytes(8).readBigUInt64BE() & 0x3fffffffffffffffn) + 1n
}
function invalid(message: string): never {
  throw new BadRequestException({ code: "INVALID_PRODUCT_DATA", message })
}
function conflict(message: string): never {
  throw new ConflictException({ code: "PRODUCT_CONFLICT", message })
}
function missing(): never {
  throw new NotFoundException({
    code: "NOT_FOUND",
    message: "Không tìm thấy cửa hàng, sản phẩm hoặc biến thể",
  })
}
function variant(row: VariantRow) {
  return {
    variantId: row.idBienThe.toString(),
    name: row.tenBienThe,
    attributes: row.thuocTinh,
    price: row.gia.toFixed(0),
    stock: row.tonKho,
    imageUrl: row.anh,
    weightGrams: row.khoiLuong,
    lengthCm: row.chieuDai,
    widthCm: row.chieuRong,
    heightCm: row.chieuCao,
    version: row.version,
    wholesaleTiers: wholesaleTiers(row),
  }
}
function wholesaleTiers(row: VariantRow) {
  return (row.wholesaleTiers ?? []) as WholesaleTier[]
}
function summary(row: ProductRow) {
  const variants = row.danhSachBienThe
  const lowest = variants.reduce<Prisma.Decimal | undefined>(
    (min, item) => (!min || item.gia.lt(min) ? item.gia : min),
    undefined
  )
  return {
    productId: row.idSanPham.toString(),
    name: row.tenSanPham,
    code: row.maSanPham,
    categoryId: row.idDanhMuc.toString(),
    price: lowest?.toFixed(0) ?? "0",
    stock: variants.reduce((sum, item) => sum + item.tonKho, 0),
    variantCount: variants.length,
    status: row.trangThai,
    moderationStatus: row.moderationStatus,
  }
}
function details(row: ProductRow): Partial<ProductDetails> {
  return (row.details ?? {}) as Partial<ProductDetails>
}
function product(row: ProductRow) {
  const data = details(row)
  return {
    ...summary(row),
    description: row.moTa,
    imageUrls: data.imageUrls ?? (row.anh ? [row.anh] : []),
    shopCategoryIds: row.danhSachChiTietDanhMuc.map((item) =>
      item.idDanhMucShop.toString()
    ),
    tags: data.tags ?? [],
    specifications: data.specifications ?? [],
    variants: row.danhSachBienThe.map(variant),
  }
}
function variantData(input: VariantInput) {
  return {
    idBienThe: nextId(),
    tenBienThe: input.name.trim(),
    thuocTinh: input.attributes.trim(),
    gia: input.price,
    tonKho: input.stock,
    anh: input.imageUrl,
    khoiLuong: input.weightGrams,
    chieuDai: input.lengthCm,
    chieuRong: input.widthCm,
    chieuCao: input.heightCm,
  }
}

function resolveVariant(input: VariantInput, resolve: MediaResolver) {
  return input.imageUrl === undefined
    ? input
    : { ...input, imageUrl: resolve(input.imageUrl) }
}

@Injectable()
export class SellerProductsService {
  constructor(
    private readonly db: PrismaService,
    private readonly media: MediaService
  ) {}

  /**
   * Ảnh tải tạm của sản phẩm chuyển vào anha/cua-hang/<mã shop>/san-pham/<mã SP>/
   * anh-<n> và bien-the-<tên biến thể> trước giao dịch (mã SP mới sinh trước).
   */
  private productMoves(
    base: string | null,
    imageUrls: string[] | undefined,
    variants: { name: string; imageUrl?: string | null }[]
  ): MediaMove[] {
    if (!base) return []
    return [
      ...(imageUrls ?? []).map((url, index) => ({
        url,
        to: `${base}/anh-${index + 1}`,
      })),
      ...variants.map((item) => ({
        url: item.imageUrl,
        to: `${base}/${labelled("bien-the", item.name)}`,
      })),
    ]
  }

  /** Thư mục ảnh của sản phẩm đã có; null khi không thuộc người bán (giao dịch sẽ trả 404). */
  private async productBase(store: bigint, seller: bigint, id: bigint) {
    const [shop, product] = await Promise.all([
      this.db.cuaHang.findFirst({
        where: { idCuaHang: store, idNguoiBan: seller },
        select: { maShop: true },
      }),
      this.db.sanPham.findFirst({
        where: { idSanPham: id, idCuaHang: store, deletedAt: null },
        select: { maSanPham: true },
      }),
    ])
    return shop?.maShop && product?.maSanPham
      ? mediaPaths.product(shop.maShop, product.maSanPham)
      : null
  }

  async list(store: bigint, seller: bigint, query: Query) {
    await this.ownedStore(this.db, store, seller)
    const search = query.search?.trim()
    const hasStock = { deletedAt: null, tonKho: { gt: 0 } }
    const limit = query.limit ?? 20
    const rows = await this.db.sanPham.findMany({
      where: {
        idCuaHang: store,
        deletedAt: null,
        idSanPham: query.cursor ? { lt: parseId(query.cursor) } : undefined,
        idDanhMuc: query.categoryId ? parseId(query.categoryId) : undefined,
        trangThai: query.status,
        danhSachBienThe:
          query.inStock === "true"
            ? { some: hasStock }
            : query.inStock === "false"
              ? { none: hasStock }
              : undefined,
        OR: search
          ? [
              { tenSanPham: { contains: search, mode: "insensitive" } },
              { maSanPham: { contains: search, mode: "insensitive" } },
            ]
          : undefined,
      },
      include,
      orderBy: { idSanPham: "desc" },
      take: limit + 1,
    })
    const items = rows.slice(0, limit).map(summary)
    return {
      items,
      nextCursor: rows.length > limit ? items.at(-1)!.productId : null,
    }
  }

  async getProduct(store: bigint, seller: bigint, id: bigint) {
    await this.ownedStore(this.db, store, seller)
    return product(await this.ownedProduct(this.db, store, id))
  }

  async create(store: bigint, seller: bigint, raw: Input) {
    const code = displayCode("SP")
    const shop = await this.db.cuaHang.findFirst({
      where: { idCuaHang: store, idNguoiBan: seller },
      select: { maShop: true },
    })
    const base = shop?.maShop ? mediaPaths.product(shop.maShop, code) : null
    const moves = this.productMoves(base, raw.imageUrls, raw.variants)
    return this.media.commit(seller, moves, (resolve) =>
      this.insert(store, seller, code, {
        ...raw,
        imageUrls: raw.imageUrls.map((url) => resolve(url)),
        variants: raw.variants.map((item) => resolveVariant(item, resolve)),
      })
    )
  }

  private insert(store: bigint, seller: bigint, code: string, input: Input) {
    return this.write(store, seller, async (tx, shop) => {
      this.requireSelling(shop)
      const category = parseId(input.categoryId)
      const shopCategories = await this.validateCategories(
        tx,
        store,
        category,
        input.shopCategoryIds
      )
      const names = input.variants.map((item) =>
        item.attributes.trim().toLowerCase()
      )
      if (new Set(names).size !== names.length)
        invalid("Tổ hợp biến thể bị trùng")
      const row = await tx.sanPham.create({
        data: {
          idSanPham: nextId(),
          maSanPham: code,
          idCuaHang: store,
          idDanhMuc: category,
          tenSanPham: input.name.trim(),
          moTa: input.description.trim(),
          anh: input.imageUrls[0],
          details: {
            imageUrls: input.imageUrls,
            tags: input.tags ?? [],
            specifications: input.specifications ?? [],
          },
          trangThai: "Hien",
          moderationStatus: "DaDuyet",
          danhSachBienThe: { create: input.variants.map(variantData) },
          danhSachChiTietDanhMuc: {
            create: shopCategories.map((idDanhMucShop) => ({
              danhMucShop: {
                connect: {
                  idDanhMucShop_idCuaHang: { idDanhMucShop, idCuaHang: store },
                },
              },
            })),
          },
        },
        include,
      })
      return product(row)
    })
  }

  async update(store: bigint, seller: bigint, id: bigint, raw: Update) {
    const base = await this.productBase(store, seller, id)
    const moves = this.productMoves(base, raw.imageUrls, [])
    return this.media.commit(seller, moves, (resolve) =>
      this.save(store, seller, id, {
        ...raw,
        ...(raw.imageUrls
          ? { imageUrls: raw.imageUrls.map((url) => resolve(url)) }
          : {}),
      })
    )
  }

  private save(store: bigint, seller: bigint, id: bigint, input: Update) {
    return this.write(store, seller, async (tx, shop) => {
      const row = await this.ownedProduct(tx, store, id)
      if (input.visibility && row.trangThai === "Khoa")
        conflict("Sản phẩm đang bị Admin khóa")
      const current = details(row)
      const imageUrls =
        input.imageUrls ?? current.imageUrls ?? (row.anh ? [row.anh] : [])
      if (input.visibility === "Hien") {
        this.requireSelling(shop)
        if (
          row.moderationStatus === "TuChoi" ||
          !row.danhSachBienThe.length ||
          !imageUrls.length ||
          !(input.description ?? row.moTa)?.trim()
        )
          conflict("Sản phẩm chưa đủ điều kiện hiển thị")
      }
      const category =
        input.categoryId === undefined ? undefined : parseId(input.categoryId)
      const categories = await this.validateCategories(
        tx,
        store,
        category,
        input.shopCategoryIds
      )
      if (input.shopCategoryIds !== undefined) {
        await tx.chiTietDanhMuc.deleteMany({
          where: { idSanPham: id, idCuaHang: store },
        })
        if (categories.length)
          await tx.chiTietDanhMuc.createMany({
            data: categories.map((idDanhMucShop) => ({
              idSanPham: id,
              idCuaHang: store,
              idDanhMucShop,
            })),
          })
      }
      const updated = await tx.sanPham.update({
        where: { idSanPham: id, idCuaHang: store, deletedAt: null },
        data: {
          tenSanPham: input.name?.trim(),
          moTa: input.description?.trim(),
          idDanhMuc: category,
          anh: input.imageUrls?.[0],
          trangThai: input.visibility,
          updatedAt: new Date(),
          details: {
            imageUrls,
            tags: input.tags ?? current.tags ?? [],
            specifications:
              input.specifications ?? current.specifications ?? [],
          },
        },
        include,
      })
      return product(updated)
    })
  }

  remove(store: bigint, seller: bigint, id: bigint) {
    return this.write(store, seller, async (tx) => {
      const row = await this.ownedProduct(tx, store, id)
      await this.checkOpenOrders(tx, store, { bienThe: { idSanPham: id } })
      const now = new Date()
      await tx.sanPham.update({
        where: { idSanPham: id, idCuaHang: store, deletedAt: null },
        data: {
          deletedAt: now,
          trangThai: row.trangThai === "Khoa" ? "Khoa" : "An",
          updatedAt: now,
        },
      })
    })
  }

  async addVariant(
    store: bigint,
    seller: bigint,
    id: bigint,
    raw: VariantInput
  ) {
    const base = await this.productBase(store, seller, id)
    return this.media.commit(
      seller,
      this.productMoves(base, [], [raw]),
      (resolve) =>
        this.insertVariant(store, seller, id, resolveVariant(raw, resolve))
    )
  }

  private insertVariant(
    store: bigint,
    seller: bigint,
    id: bigint,
    input: VariantInput
  ) {
    return this.write(store, seller, async (tx) => {
      const row = await this.ownedProduct(tx, store, id)
      if (
        row.danhSachBienThe.some(
          (item) =>
            item.thuocTinh.trim().toLowerCase() ===
            input.attributes.trim().toLowerCase()
        )
      )
        conflict("Tổ hợp biến thể đã tồn tại")
      return variant(
        await tx.bienThe.create({
          data: { idSanPham: id, ...variantData(input) },
        })
      )
    })
  }

  updateVariant(
    store: bigint,
    seller: bigint,
    id: bigint,
    variantId: bigint,
    input: VariantUpdate
  ) {
    return this.write(store, seller, async (tx) => {
      const row = await this.ownedProduct(tx, store, id)
      const selected =
        row.danhSachBienThe.find((item) => item.idBienThe === variantId) ??
        missing()
      if (input.version !== selected.version)
        conflict("Giá hoặc tồn kho đã thay đổi")
      if (
        input.price === undefined &&
        input.stock === undefined &&
        input.weightGrams === undefined &&
        input.lengthCm === undefined &&
        input.widthCm === undefined &&
        input.heightCm === undefined
      )
        invalid("Cần gửi giá, tồn kho hoặc thông số đóng gói")
      const retailPrice = input.price
      if (
        retailPrice !== undefined &&
        wholesaleTiers(selected).some(
          (tier) => BigInt(tier.unitPrice) > BigInt(retailPrice)
        )
      )
        conflict("Cần giảm giá sỉ trước khi giảm giá lẻ")
      return variant(
        await tx.bienThe.update({
          where: {
            idBienThe: variantId,
            idSanPham: id,
            deletedAt: null,
            version: input.version,
          },
          data: {
            gia: input.price,
            tonKho: input.stock,
            khoiLuong: input.weightGrams,
            chieuDai: input.lengthCm,
            chieuRong: input.widthCm,
            chieuCao: input.heightCm,
            version: { increment: 1 },
            updatedAt: new Date(),
          },
        })
      )
    })
  }

  setWholesalePrices(
    store: bigint,
    seller: bigint,
    id: bigint,
    input: WholesaleInput
  ) {
    return this.write(store, seller, async (tx) => {
      const row = await this.ownedProduct(tx, store, id)
      const variantId = parseId(input.variantId)
      const selected =
        row.danhSachBienThe.find((item) => item.idBienThe === variantId) ??
        missing()
      if (selected.version !== input.version)
        conflict("Giá hoặc tồn kho biến thể đã thay đổi")

      const tiers = [...input.tiers].sort(
        (a, b) => a.minQuantity - b.minQuantity
      )
      for (const [index, tier] of tiers.entries()) {
        const next = tiers[index + 1]
        if (
          (tier.maxQuantity !== undefined &&
            tier.maxQuantity < tier.minQuantity) ||
          (next &&
            (tier.maxQuantity === undefined ||
              tier.maxQuantity >= next.minQuantity))
        )
          invalid("Khoảng số lượng giá sỉ không hợp lệ hoặc chồng nhau")
        if (selected.gia.lt(tier.unitPrice))
          invalid("Giá sỉ không được cao hơn giá lẻ của biến thể")
      }

      const updated = await tx.bienThe.update({
        where: {
          idBienThe: variantId,
          idSanPham: id,
          deletedAt: null,
          version: input.version,
        },
        data: {
          wholesaleTiers: tiers,
          version: { increment: 1 },
          updatedAt: new Date(),
        },
        select: { version: true },
      })
      return { variantId: input.variantId, version: updated.version, tiers }
    })
  }

  removeVariant(store: bigint, seller: bigint, id: bigint, variantId: bigint) {
    return this.write(store, seller, async (tx) => {
      const row = await this.ownedProduct(tx, store, id)
      if (!row.danhSachBienThe.some((item) => item.idBienThe === variantId))
        missing()
      if (row.danhSachBienThe.length <= 1)
        conflict("Không thể xóa biến thể cuối cùng")
      await this.checkOpenOrders(tx, store, { idBienThe: variantId })
      const now = new Date()
      await tx.bienThe.update({
        where: { idBienThe: variantId, idSanPham: id, deletedAt: null },
        data: { deletedAt: now, updatedAt: now, version: { increment: 1 } },
      })
    })
  }

  private async ownedStore(
    tx: Prisma.TransactionClient,
    store: bigint,
    seller: bigint
  ) {
    return (
      (await tx.cuaHang.findFirst({
        where: { idCuaHang: store, idNguoiBan: seller },
        select: { trangThai: true, trangThaiXacMinh: true },
      })) ?? missing()
    )
  }

  private async ownedProduct(
    tx: Prisma.TransactionClient,
    store: bigint,
    id: bigint
  ) {
    return (
      (await tx.sanPham.findFirst({
        where: { idSanPham: id, idCuaHang: store, deletedAt: null },
        include,
      })) ?? missing()
    )
  }

  private requireSelling(
    shop: Awaited<ReturnType<SellerProductsService["ownedStore"]>>
  ) {
    if (shop.trangThai !== "HoatDong" || shop.trangThaiXacMinh !== "DaXacMinh")
      conflict("Cửa hàng phải đang hoạt động và đã được duyệt")
  }

  private async validateCategories(
    tx: Prisma.TransactionClient,
    store: bigint,
    category?: bigint,
    shopIds?: string[]
  ) {
    if (
      category !== undefined &&
      !(await tx.danhMuc.findUnique({
        where: { idDanhMuc: category },
        select: { idDanhMuc: true },
      }))
    )
      invalid("Danh mục sàn không tồn tại")
    const ids = shopIds?.map(parseId) ?? []
    if (new Set(ids).size !== ids.length)
      invalid("Danh mục shop bị trùng hoặc ngoài phạm vi cửa hàng")
    if (!ids.length) return ids
    const rows = await tx.danhMucShop.findMany({
      where: { idCuaHang: store, idDanhMucShop: { in: ids } },
      select: { idDanhMucShop: true, idDanhMucShopCha: true },
    })
    if (rows.length !== ids.length)
      invalid("Danh mục shop bị trùng hoặc ngoài phạm vi cửa hàng")
    // Chọn danh mục con thì sản phẩm cũng thuộc danh mục cha (cùng cửa hàng nhờ khóa ngoại).
    const effective = new Set(ids)
    for (const row of rows)
      if (row.idDanhMucShopCha !== null) effective.add(row.idDanhMucShopCha)
    return [...effective]
  }

  private async checkOpenOrders(
    tx: Prisma.TransactionClient,
    store: bigint,
    where: Prisma.ChiTietDonHangWhereInput
  ) {
    if (
      await tx.chiTietDonHang.findFirst({
        where: {
          ...where,
          idCuaHang: store,
          donHangRieng: {
            trangThaiDon: { notIn: ["DaNhan", "DaHuy", "DaHoanTien"] },
          },
        },
        select: { idDonHang: true },
      })
    )
      conflict("Sản phẩm hoặc biến thể có đơn chưa hoàn tất")
  }

  private async write<T>(
    store: bigint,
    seller: bigint,
    run: (
      tx: Prisma.TransactionClient,
      shop: Awaited<ReturnType<SellerProductsService["ownedStore"]>>
    ) => Promise<T>
  ) {
    try {
      return await this.db.$transaction(
        async (tx) => {
          const shop = await this.ownedStore(tx, store, seller)
          if (shop.trangThai === "BiKhoa") conflict("Cửa hàng đang bị khóa")
          return run(tx, shop)
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      )
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ["P2002", "P2025", "P2034"].includes(error.code)
      )
        conflict("Dữ liệu vừa thay đổi hoặc bị trùng. Vui lòng tải lại.")
      throw error
    }
  }
}
