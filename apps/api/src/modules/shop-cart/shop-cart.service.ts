import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import type { z } from "zod"
import type {
  ShopCartAddCartItemBody,
  ShopCartUpdateCartItemBody,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { Prisma } from "../../../generated/prisma/client.js"
import { requireCode } from "../../common/public-code.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { PublicCatalogPolicy } from "../shop-catalog/public-catalog.policy.js"
import { groupCart, lineStatus, type Cart } from "./cart-lines.js"

type AddInput = z.infer<typeof ShopCartAddCartItemBody>
type UpdateInput = z.infer<typeof ShopCartUpdateCartItemBody>

const visibilitySelect = {
  trangThai: true,
  deletedAt: true,
  moderationStatus: true,
  cuaHang: { select: { trangThai: true, trangThaiXacMinh: true } },
} satisfies Prisma.SanPhamSelect

const lineSelect = {
  idBienThe: true,
  soLuong: true,
  ngayThem: true,
  bienThe: {
    select: {
      idSanPham: true,
      tenBienThe: true,
      anh: true,
      gia: true,
      tonKho: true,
      wholesaleTiers: true,
      deletedAt: true,
      sanPham: {
        select: {
          ...visibilitySelect,
          maSanPham: true,
          tenSanPham: true,
          anh: true,
          idCuaHang: true,
          cuaHang: {
            select: {
              maShop: true,
              tenShop: true,
              trangThai: true,
              trangThaiXacMinh: true,
            },
          },
        },
      },
    },
  },
} satisfies Prisma.ChiTietGioHangSelect

function cartItemMissing(): never {
  throw new NotFoundException({
    code: "CART_ITEM_NOT_FOUND",
    message: "Không tìm thấy sản phẩm trong giỏ",
  })
}
function variantMissing(): never {
  throw new NotFoundException({
    code: "VARIANT_NOT_FOUND",
    message: "Không tìm thấy biến thể của sản phẩm",
  })
}
function unavailable(): never {
  throw new ConflictException({
    code: "VARIANT_UNAVAILABLE",
    message: "Biến thể đã hết hàng hoặc ngừng bán",
  })
}
function insufficient(stock: number): never {
  throw new ConflictException({
    code: "INSUFFICIENT_STOCK",
    message: `Số lượng vượt tồn kho hiện có (${stock})`,
  })
}

/**
 * Giỏ hàng người mua (C-023, C-025–C-028). Một dòng cho mỗi (người mua, biến thể)
 * nên itemId là ID biến thể của dòng; không giữ tồn, tồn chỉ trừ khi đặt hàng (R-16).
 */
@Injectable()
export class ShopCartService {
  constructor(
    private readonly db: PrismaService,
    private readonly policy: PublicCatalogPolicy
  ) {}

  async cart(buyer: bigint): Promise<Cart> {
    const rows = await this.db.chiTietGioHang.findMany({
      where: { idNguoiMua: buyer },
      select: lineSelect,
    })
    return groupCart(
      rows.map((row) => {
        const variant = row.bienThe
        const product = variant.sanPham
        const sellable =
          variant.deletedAt === null && this.policy.isPublicProduct(product)
        const basePrice = variant.gia.toFixed(0)
        const quote = this.policy.quote(
          basePrice,
          variant.wholesaleTiers,
          row.soLuong
        )
        return {
          storeId: product.idCuaHang.toString(),
          storeCode: requireCode(product.cuaHang.maShop, "gian hàng"),
          storeName: product.cuaHang.tenShop,
          itemId: row.idBienThe.toString(),
          productId: variant.idSanPham.toString(),
          productCode: requireCode(product.maSanPham, "sản phẩm"),
          variantId: row.idBienThe.toString(),
          name: product.tenSanPham,
          variantName: variant.tenBienThe,
          imageUrl: variant.anh ?? product.anh ?? null,
          quantity: row.soLuong,
          price: quote.unitPrice,
          basePrice,
          lineTotal: quote.lineTotal,
          stock: sellable ? variant.tonKho : 0,
          status: lineStatus(sellable, variant.tonKho, row.soLuong),
          addedAt: row.ngayThem.toISOString(),
        }
      })
    )
  }

  /** C-023: cộng dồn vào dòng cùng biến thể (R-21); tổng sau cộng không vượt tồn. */
  async add(buyer: bigint, input: AddInput) {
    const idBienThe = BigInt(input.variantId)
    await this.write(async (tx) => {
      const variant = await tx.bienThe.findFirst({
        where: {
          idBienThe,
          idSanPham: BigInt(input.productId),
          deletedAt: null,
          sanPham: this.policy.productWhere,
        },
        select: { tonKho: true },
      })
      if (!variant) variantMissing()
      if (variant.tonKho <= 0) unavailable()
      const key = { idNguoiMua_idBienThe: { idNguoiMua: buyer, idBienThe } }
      const existing = await tx.chiTietGioHang.findUnique({
        where: key,
        select: { soLuong: true },
      })
      const quantity = (existing?.soLuong ?? 0) + input.quantity
      if (quantity > variant.tonKho) insufficient(variant.tonKho)
      const now = new Date()
      if (existing)
        await tx.chiTietGioHang.update({
          where: key,
          data: { soLuong: quantity, updatedAt: now },
        })
      else
        await tx.chiTietGioHang.create({
          data: {
            idNguoiMua: buyer,
            idBienThe,
            soLuong: quantity,
            ngayThem: now,
            updatedAt: now,
          },
        })
    })
    return this.cart(buyer)
  }

  /**
   * C-026/C-027: quantity tuyệt đối; đổi biến thể trong cùng sản phẩm thì gộp vào
   * dòng sẵn có của biến thể mới và xóa dòng cũ (itemId cũ hết hiệu lực).
   */
  async update(buyer: bigint, itemId: bigint, input: UpdateInput) {
    await this.write(async (tx) => {
      const currentKey = {
        idNguoiMua_idBienThe: { idNguoiMua: buyer, idBienThe: itemId },
      }
      const current =
        (await tx.chiTietGioHang.findUnique({
          where: currentKey,
          select: {
            soLuong: true,
            ngayThem: true,
            bienThe: {
              select: {
                idSanPham: true,
                tonKho: true,
                deletedAt: true,
                sanPham: { select: visibilitySelect },
              },
            },
          },
        })) ?? cartItemMissing()
      const quantity = input.quantity ?? current.soLuong
      const target =
        input.variantId === undefined ? itemId : BigInt(input.variantId)
      const now = new Date()
      if (target === itemId) {
        const variant = current.bienThe
        if (
          variant.deletedAt !== null ||
          !this.policy.isPublicProduct(variant.sanPham)
        )
          unavailable()
        if (quantity > variant.tonKho) insufficient(variant.tonKho)
        await tx.chiTietGioHang.update({
          where: currentKey,
          data: { soLuong: quantity, updatedAt: now },
        })
        return
      }
      const variant =
        (await tx.bienThe.findFirst({
          where: {
            idBienThe: target,
            idSanPham: current.bienThe.idSanPham,
            deletedAt: null,
          },
          select: { tonKho: true, sanPham: { select: visibilitySelect } },
        })) ?? variantMissing()
      if (!this.policy.isPublicProduct(variant.sanPham) || variant.tonKho <= 0)
        unavailable()
      const targetKey = {
        idNguoiMua_idBienThe: { idNguoiMua: buyer, idBienThe: target },
      }
      const existing = await tx.chiTietGioHang.findUnique({
        where: targetKey,
        select: { soLuong: true },
      })
      const merged = (existing?.soLuong ?? 0) + quantity
      if (merged > variant.tonKho) insufficient(variant.tonKho)
      await tx.chiTietGioHang.delete({ where: currentKey })
      if (existing)
        await tx.chiTietGioHang.update({
          where: targetKey,
          data: { soLuong: merged, updatedAt: now },
        })
      else
        await tx.chiTietGioHang.create({
          data: {
            idNguoiMua: buyer,
            idBienThe: target,
            soLuong: merged,
            ngayThem: current.ngayThem,
            updatedAt: now,
          },
        })
    })
    return this.cart(buyer)
  }

  /** C-028: xóa cứng dòng giỏ của chính người mua. */
  async remove(buyer: bigint, itemId: bigint) {
    const result = await this.db.chiTietGioHang.deleteMany({
      where: { idNguoiMua: buyer, idBienThe: itemId },
    })
    if (!result.count) cartItemMissing()
    return this.cart(buyer)
  }

  private async write(run: (tx: Prisma.TransactionClient) => Promise<void>) {
    try {
      await this.db.$transaction(run, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      })
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ["P2002", "P2025", "P2034"].includes(error.code)
      )
        throw new ConflictException({
          code: "CART_CONFLICT",
          message: "Giỏ hàng vừa thay đổi. Vui lòng thử lại.",
        })
      throw error
    }
  }
}
