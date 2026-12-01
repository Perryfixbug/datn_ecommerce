import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import { randomBytes } from "node:crypto"
import type { z } from "zod"
import type {
  CatalogCategoriesCreateBody,
  CatalogCategoriesUpdateBody,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { Prisma } from "../../../generated/prisma/client.js"
import { storeId as parseId } from "../../common/store-id.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"

type Create = z.infer<typeof CatalogCategoriesCreateBody>
type Update = z.infer<typeof CatalogCategoriesUpdateBody>
// Sản phẩm chưa xóa gắn trực tiếp vào danh mục, thứ tự ổn định theo ID.
const withProducts = {
  danhSachChiTietDanhMuc: {
    where: { sanPham: { deletedAt: null } },
    select: { idSanPham: true },
    orderBy: { idSanPham: "asc" },
  },
} satisfies Prisma.DanhMucShopInclude
type Category = Prisma.DanhMucShopGetPayload<{
  include: typeof withProducts
}>
const shopSelect = {
  trangThai: true,
  danhMucHienThi: true,
} satisfies Prisma.CuaHangSelect
type Shop = Prisma.CuaHangGetPayload<{ select: typeof shopSelect }>

function summary(row: Category) {
  return {
    categoryId: row.idDanhMucShop.toString(),
    parentId: row.idDanhMucShopCha?.toString() ?? null,
    name: row.tenDanhMuc,
    productCount: row.danhSachChiTietDanhMuc.length,
    productIds: row.danhSachChiTietDanhMuc.map((link) =>
      link.idSanPham.toString()
    ),
  }
}

function missing(): never {
  throw new NotFoundException({
    code: "NOT_FOUND",
    message: "Không tìm thấy cửa hàng hoặc danh mục",
  })
}
function invalid(message: string): never {
  throw new BadRequestException({ code: "INVALID_CATEGORY", message })
}
function conflict(message: string): never {
  throw new ConflictException({ code: "CATEGORY_CONFLICT", message })
}

@Injectable()
export class SellerCatalogService {
  constructor(private readonly db: PrismaService) {}

  async list(store: bigint, seller: bigint) {
    await this.shop(this.db, store, seller)
    const items = await this.db.danhMucShop.findMany({
      where: { idCuaHang: store },
      orderBy: [
        { idDanhMucShopCha: { sort: "asc", nulls: "first" } },
        { idDanhMucShop: "asc" },
      ],
      include: withProducts,
    })
    return { items: items.map(summary) }
  }

  create(store: bigint, seller: bigint, input: Create) {
    return this.write(store, seller, async (tx) => {
      const parent = input.parentId ? parseId(input.parentId) : null
      const name = input.name.trim()
      await this.checkParent(tx, store, parent)
      await this.checkName(tx, store, parent, name)
      const products = await this.products(tx, store, input.productIds ?? [])
      const id = (randomBytes(8).readBigUInt64BE() & 0x3fffffffffffffffn) + 1n
      await tx.danhMucShop.create({
        data: {
          idDanhMucShop: id,
          idCuaHang: store,
          idDanhMucShopCha: parent,
          tenDanhMuc: name,
        },
      })
      await this.linkProducts(tx, store, id, products)
      // Bất biến hai cấp: sản phẩm của danh mục con luôn thuộc danh mục cha.
      if (parent !== null) await this.linkProducts(tx, store, parent, products)
      return summary(await this.category(tx, store, id))
    })
  }

  update(store: bigint, seller: bigint, id: bigint, input: Update) {
    return this.write(store, seller, async (tx) => {
      const current = await this.category(tx, store, id)
      const parent =
        input.parentId === undefined
          ? current.idDanhMucShopCha
          : input.parentId
            ? parseId(input.parentId)
            : null
      const name = input.name?.trim() ?? current.tenDanhMuc
      if (parent !== current.idDanhMucShopCha)
        await this.checkParent(tx, store, parent, id)
      if (name !== current.tenDanhMuc || parent !== current.idDanhMucShopCha)
        await this.checkName(tx, store, parent, name, id)
      const products =
        input.productIds === undefined
          ? undefined
          : await this.products(tx, store, input.productIds)
      await tx.danhMucShop.update({
        where: { idDanhMucShop: id, idCuaHang: store },
        data: {
          tenDanhMuc: name,
          idDanhMucShopCha: parent,
          updatedAt: new Date(),
        },
      })
      if (products !== undefined) {
        await tx.chiTietDanhMuc.deleteMany({
          where: { idDanhMucShop: id, idCuaHang: store },
        })
        await this.linkProducts(tx, store, id, products)
        // Bỏ sản phẩm khỏi danh mục cha thì bỏ luôn khỏi các danh mục con.
        const children =
          parent === null
            ? await tx.danhMucShop.findMany({
                where: { idCuaHang: store, idDanhMucShopCha: id },
                select: { idDanhMucShop: true },
              })
            : []
        if (children.length)
          await tx.chiTietDanhMuc.deleteMany({
            where: {
              idCuaHang: store,
              idDanhMucShop: {
                in: children.map((child) => child.idDanhMucShop),
              },
              idSanPham: { notIn: products },
            },
          })
      }
      // Danh mục con (mới chuyển vào cha hoặc vừa thay sản phẩm) phải có
      // toàn bộ sản phẩm của nó trong danh mục cha.
      if (
        parent !== null &&
        (products !== undefined || parent !== current.idDanhMucShopCha)
      ) {
        const links = await tx.chiTietDanhMuc.findMany({
          where: { idDanhMucShop: id, idCuaHang: store },
          select: { idSanPham: true },
        })
        await this.linkProducts(
          tx,
          store,
          parent,
          links.map((link) => link.idSanPham)
        )
      }
      return summary(await this.category(tx, store, id))
    })
  }

  remove(store: bigint, seller: bigint, id: bigint) {
    return this.write(store, seller, async (tx, shop) => {
      await this.category(tx, store, id)
      const rows = await tx.danhMucShop.findMany({
        where: { idCuaHang: store },
        select: { idDanhMucShop: true, idDanhMucShopCha: true },
      })
      const children = new Map<bigint, bigint[]>()
      for (const row of rows) {
        if (row.idDanhMucShopCha === null) continue
        const siblings = children.get(row.idDanhMucShopCha) ?? []
        siblings.push(row.idDanhMucShop)
        children.set(row.idDanhMucShopCha, siblings)
      }
      const branch = new Set([id])
      for (const parent of branch)
        for (const child of children.get(parent) ?? []) branch.add(child)

      const where = { idCuaHang: store, idDanhMucShop: { in: [...branch] } }
      await tx.chiTietDanhMuc.deleteMany({ where })
      await tx.danhMucShop.deleteMany({ where })
      const deleted = new Set([...branch].map(String))
      const featured = shop.danhMucHienThi.filter(
        (category) => !deleted.has(category)
      )
      if (featured.length !== shop.danhMucHienThi.length)
        await tx.cuaHang.update({
          where: { idCuaHang: store, idNguoiBan: seller },
          data: { danhMucHienThi: featured, updatedAt: new Date() },
        })
    })
  }

  private async shop(
    tx: Prisma.TransactionClient,
    store: bigint,
    seller: bigint
  ) {
    return (
      (await tx.cuaHang.findFirst({
        where: { idCuaHang: store, idNguoiBan: seller },
        select: shopSelect,
      })) ?? missing()
    )
  }

  private async category(
    tx: Prisma.TransactionClient,
    store: bigint,
    id: bigint
  ) {
    return (
      (await tx.danhMucShop.findFirst({
        where: { idDanhMucShop: id, idCuaHang: store },
        include: withProducts,
      })) ?? missing()
    )
  }

  private async checkParent(
    tx: Prisma.TransactionClient,
    store: bigint,
    parent: bigint | null,
    id?: bigint
  ) {
    if (parent === null) return
    if (parent === id) invalid("Danh mục không thể làm cha của chính nó")
    const row = await tx.danhMucShop.findFirst({
      where: { idDanhMucShop: parent, idCuaHang: store },
      select: { idDanhMucShopCha: true },
    })
    if (!row) invalid("Danh mục cha phải thuộc cửa hàng")
    if (
      row.idDanhMucShopCha !== null ||
      (id !== undefined &&
        (await tx.danhMucShop.findFirst({
          where: { idCuaHang: store, idDanhMucShopCha: id },
          select: { idDanhMucShop: true },
        })))
    )
      invalid("Danh mục cửa hàng chỉ được có tối đa hai cấp")
  }

  private async checkName(
    tx: Prisma.TransactionClient,
    store: bigint,
    parent: bigint | null,
    name: string,
    id?: bigint
  ) {
    if (
      await tx.danhMucShop.findFirst({
        where: {
          idCuaHang: store,
          idDanhMucShopCha: parent,
          idDanhMucShop: id === undefined ? undefined : { not: id },
          tenDanhMuc: { equals: name, mode: "insensitive" },
        },
        select: { idDanhMucShop: true },
      })
    )
      conflict("Tên danh mục đã tồn tại trong cùng cấp và cùng danh mục cha")
  }

  private async products(
    tx: Prisma.TransactionClient,
    store: bigint,
    input: string[]
  ) {
    const ids = input.map(parseId)
    if (
      new Set(ids).size !== ids.length ||
      (ids.length &&
        (await tx.sanPham.count({
          where: { idCuaHang: store, idSanPham: { in: ids }, deletedAt: null },
        })) !== ids.length)
    )
      invalid("Sản phẩm bị trùng, đã xóa hoặc ngoài cửa hàng")
    return ids
  }

  private async linkProducts(
    tx: Prisma.TransactionClient,
    store: bigint,
    category: bigint,
    products: bigint[]
  ) {
    if (products.length)
      await tx.chiTietDanhMuc.createMany({
        data: products.map((idSanPham) => ({
          idSanPham,
          idCuaHang: store,
          idDanhMucShop: category,
        })),
        // Khóa chính (idSanPham, idDanhMucShop) bỏ qua liên kết đã có.
        skipDuplicates: true,
      })
  }

  private async write<T>(
    store: bigint,
    seller: bigint,
    run: (tx: Prisma.TransactionClient, shop: Shop) => Promise<T>
  ) {
    try {
      return await this.db.$transaction(
        async (tx) => {
          const shop = await this.shop(tx, store, seller)
          if (shop.trangThai === "BiKhoa") conflict("Cửa hàng đang bị khóa")
          return run(tx, shop)
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      )
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ["P2002", "P2003", "P2025", "P2034"].includes(error.code)
      )
        conflict("Danh mục vừa thay đổi hoặc bị trùng. Vui lòng tải lại.")
      throw error
    }
  }
}
