import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import type { z } from "zod"
import {
  ProductModerationListProductModerationQueryParams,
  ProductModerationListProductModerationResponse,
  ProductModerationGetProductModerationResponse,
} from "../../../../../packages/api-contract/src/generated/admin.js"
import { Prisma } from "../../../generated/prisma/client.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"

export type ModerationQuery = z.infer<
  typeof ProductModerationListProductModerationQueryParams
>
const include = {
  cuaHang: { select: { tenShop: true, idNguoiBan: true } },
  danhMuc: { select: { tenDanhMuc: true } },
} satisfies Prisma.SanPhamInclude
type Product = Prisma.SanPhamGetPayload<{ include: typeof include }>
export function moderationId(value: string) {
  const id = BigInt(value)
  if (id < 1n || id > 9223372036854775807n)
    throw new BadRequestException({
      code: "VALIDATION_ERROR",
      message: "ID vượt miền bigint",
    })
  return id
}
function summary(product: Product) {
  return ProductModerationListProductModerationResponse.shape.items.element.parse(
    {
      productId: product.idSanPham.toString(),
      code: product.maSanPham,
      name: product.tenSanPham,
      image: product.anh,
      storeId: product.idCuaHang.toString(),
      storeName: product.cuaHang.tenShop,
      categoryId: product.idDanhMuc.toString(),
      categoryName: product.danhMuc.tenDanhMuc,
      visibility: product.trangThai,
      moderationStatus: product.moderationStatus,
      version: product.moderationVersion,
      createdAt: product.createdAt.toISOString(),
    }
  )
}
@Injectable()
export class ProductModerationService {
  constructor(private readonly db: PrismaService) {}
  async list(query: ModerationQuery) {
    const where: Prisma.SanPhamWhereInput = {
      moderationStatus: query.status,
      idCuaHang: query.storeId ? moderationId(query.storeId) : undefined,
      OR: query.search
        ? [
            { tenSanPham: { contains: query.search, mode: "insensitive" } },
            { maSanPham: { contains: query.search, mode: "insensitive" } },
          ]
        : undefined,
    }
    return this.db.$transaction(
      async (tx) => {
        const total = await tx.sanPham.count({ where })
        const rows = await tx.sanPham.findMany({
          where: {
            ...where,
            idSanPham: query.cursor
              ? { lt: moderationId(query.cursor) }
              : undefined,
          },
          orderBy: { idSanPham: "desc" },
          take: query.limit + 1,
          include,
        })
        const items = rows.slice(0, query.limit).map(summary)
        return {
          total,
          items,
          nextCursor:
            rows.length > query.limit ? items.at(-1)!.productId : null,
        }
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
    )
  }
  async detail(id: bigint) {
    const product = await this.db.sanPham.findUnique({
      where: { idSanPham: id },
      include: {
        ...include,
        danhSachBienThe: { orderBy: { idBienThe: "asc" } },
      },
    })
    if (!product) this.notFound()
    return ProductModerationGetProductModerationResponse.parse({
      ...summary(product),
      description: product.moTa,
      classification: product.phanLoai,
      updatedAt: product.updatedAt.toISOString(),
      rejectionReason: product.rejectionReason,
      reviewedAt: product.reviewedAt?.toISOString() ?? null,
      variants: product.danhSachBienThe.map((variant) => ({
        variantId: variant.idBienThe.toString(),
        name: variant.tenBienThe,
        attributes: variant.thuocTinh,
        image: variant.anh,
        price: variant.gia.toFixed(0),
        stock: variant.tonKho,
      })),
    })
  }
  private notFound(): never {
    throw new NotFoundException({
      code: "NOT_FOUND",
      message: "Không tìm thấy sản phẩm",
    })
  }
}
