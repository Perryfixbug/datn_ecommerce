import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import type { z } from "zod"
import {
  SellerStoresGetAppearanceResponse,
  SellerStoresGetStoreResponse,
  SellerStoresListResponse,
  type SellerStoresUpdateAppearanceBody,
  type SellerStoresUpdateStoreBody,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { Prisma } from "../../../generated/prisma/client.js"
import { storeId } from "../../common/store-id.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { mediaPaths } from "../../common/media-path.js"
import {
  type MediaMove,
  type MediaResolver,
  MediaService,
} from "../media/media.service.js"
import { StoreOrderClosureService } from "../seller-orders/store-order-closure.service.js"

type StoreUpdate = z.infer<typeof SellerStoresUpdateStoreBody>
type AppearanceUpdate = z.infer<typeof SellerStoresUpdateAppearanceBody>
const summarySelect = {
  idCuaHang: true,
  tenShop: true,
  maShop: true,
  tinh: true,
  trangThai: true,
  trangThaiXacMinh: true,
} satisfies Prisma.CuaHangSelect
export const detailSelect = {
  ...summarySelect,
  anh: true,
  moTa: true,
  xa: true,
  diaChiChiTiet: true,
  soDienThoai: true,
  lyDoTuChoi: true,
} satisfies Prisma.CuaHangSelect
const appearanceSelect = {
  giaoDien: true,
  danhMucHienThi: true,
  trangThai: true,
} satisfies Prisma.CuaHangSelect

function summary(
  row: Prisma.CuaHangGetPayload<{ select: typeof summarySelect }>
) {
  return {
    storeId: row.idCuaHang.toString(),
    name: row.tenShop,
    code: row.maShop,
    province: row.tinh,
    status: row.trangThai,
    verificationStatus: row.trangThaiXacMinh,
  }
}

export function detail(
  row: Prisma.CuaHangGetPayload<{ select: typeof detailSelect }>
) {
  return SellerStoresGetStoreResponse.parse({
    ...summary(row),
    imageUrl: row.anh,
    description: row.moTa,
    ward: row.xa,
    address: row.diaChiChiTiet,
    phone: row.soDienThoai,
    rejectionReason: row.lyDoTuChoi,
  })
}

function appearance(
  row: Prisma.CuaHangGetPayload<{ select: typeof appearanceSelect }>
) {
  const config = row.giaoDien as { desktop?: unknown; mobile?: unknown }
  return SellerStoresGetAppearanceResponse.parse({
    desktop: config.desktop ?? {},
    mobile: config.mobile ?? {},
    categoryIds: row.danhMucHienThi,
  })
}

function referenceIds(ids: string[]) {
  if (new Set(ids).size !== ids.length)
    throw new BadRequestException({
      code: "DUPLICATE_REFERENCE",
      message: "Danh sách có mã bị trùng",
    })
  return ids.map(storeId)
}

function notFound(): never {
  throw new NotFoundException({
    code: "NOT_FOUND",
    message: "Không tìm thấy gian hàng",
  })
}

function conflict(): never {
  throw new ConflictException({
    code: "STORE_WRITE_CONFLICT",
    message: "Gian hàng bị khóa hoặc vừa thay đổi. Vui lòng tải lại.",
  })
}

function unverified(): never {
  throw new ConflictException({
    code: "STORE_NOT_VERIFIED",
    message: "Gian hàng chưa được duyệt nên chưa thể tạm đóng hoặc mở lại",
  })
}

type BusinessStatus = "HoatDong" | "TamDong"

function resolveLayout<L extends AppearanceUpdate["desktop"]>(
  layout: L,
  resolve: MediaResolver
): L {
  if (!layout) return layout
  return {
    ...layout,
    ...(layout.coverImageUrl !== undefined
      ? { coverImageUrl: resolve(layout.coverImageUrl) }
      : {}),
    ...(layout.bannerUrls
      ? { bannerUrls: layout.bannerUrls.map((url) => resolve(url)) }
      : {}),
  }
}

@Injectable()
export class SellerStoresService {
  constructor(
    private readonly db: PrismaService,
    private readonly closure: StoreOrderClosureService,
    private readonly media: MediaService
  ) {}

  async list(sellerId: bigint) {
    const rows = await this.db.cuaHang.findMany({
      where: { idNguoiBan: sellerId },
      orderBy: { idCuaHang: "desc" },
      select: summarySelect,
    })
    return SellerStoresListResponse.parse({
      items: rows.map(summary),
      total: rows.length,
    })
  }

  async get(store: bigint, seller: bigint) {
    const row = await this.db.cuaHang.findFirst({
      where: { idCuaHang: store, idNguoiBan: seller },
      select: detailSelect,
    })
    return detail(row ?? notFound())
  }

  async update(store: bigint, seller: bigint, input: StoreUpdate) {
    const code = await this.storeCode(store, seller)
    const moves = code
      ? [{ url: input.imageUrl, to: `${mediaPaths.storeImage(code)}/anh` }]
      : []
    return this.media.commit(seller, moves, (resolve) =>
      this.saveStore(store, seller, {
        ...input,
        imageUrl: resolve(input.imageUrl),
      })
    )
  }

  private saveStore(store: bigint, seller: bigint, input: StoreUpdate) {
    return this.mutate(store, seller, async (tx, where) =>
      detail(
        await tx.cuaHang.update({
          where,
          data: {
            tenShop: input.name?.trim(),
            moTa: input.description,
            anh: input.imageUrl,
            updatedAt: new Date(),
          },
          select: detailSelect,
        })
      )
    )
  }

  async getAppearance(store: bigint, seller: bigint) {
    const row = await this.db.cuaHang.findFirst({
      where: { idCuaHang: store, idNguoiBan: seller },
      select: appearanceSelect,
    })
    return appearance(row ?? notFound())
  }

  /** Ảnh bìa/banner tải tạm chuyển vào anha/cua-hang/<mã>/anh-cua-hang|banner. */
  async updateAppearance(store: bigint, seller: bigint, raw: AppearanceUpdate) {
    const code = await this.storeCode(store, seller)
    const moves: MediaMove[] = []
    if (code)
      for (const layout of [raw.desktop, raw.mobile]) {
        moves.push({
          url: layout?.coverImageUrl,
          to: `${mediaPaths.storeImage(code)}/anh-bia`,
        })
        layout?.bannerUrls?.forEach((url, index) =>
          moves.push({
            url,
            to: `${mediaPaths.storeBanner(code)}/banner-${index + 1}`,
          })
        )
      }
    return this.media.commit(seller, moves, (resolve) =>
      this.saveAppearance(store, seller, {
        ...raw,
        desktop: resolveLayout(raw.desktop, resolve),
        mobile: resolveLayout(raw.mobile, resolve),
      })
    )
  }

  /** Mã gian hàng của người bán (đọc ngoài giao dịch để đặt tên ảnh); null khi không thuộc. */
  private async storeCode(store: bigint, seller: bigint) {
    const row = await this.db.cuaHang.findFirst({
      where: { idCuaHang: store, idNguoiBan: seller },
      select: { maShop: true },
    })
    return row?.maShop ?? null
  }

  private saveAppearance(
    store: bigint,
    seller: bigint,
    input: AppearanceUpdate
  ) {
    return this.mutate(store, seller, async (tx, where, current) => {
      const desktopIds = referenceIds(input.desktop?.featuredProductIds ?? [])
      const mobileIds = referenceIds(input.mobile?.featuredProductIds ?? [])
      const ids = [...new Set([...desktopIds, ...mobileIds])]
      if (
        ids.length &&
        (await tx.sanPham.count({
          where: { idCuaHang: store, idSanPham: { in: ids } },
        })) !== ids.length
      )
        throw new BadRequestException({
          code: "INVALID_STORE_PRODUCT",
          message: "Sản phẩm nổi bật phải thuộc gian hàng",
        })

      const existing = appearance(current)
      const giaoDien = {
        desktop: { ...existing.desktop, ...input.desktop },
        mobile: { ...existing.mobile, ...input.mobile },
      }
      return appearance(
        await tx.cuaHang.update({
          where,
          data: { giaoDien, updatedAt: new Date() },
          select: appearanceSelect,
        })
      )
    })
  }

  async updateCategories(store: bigint, seller: bigint, categoryIds: string[]) {
    return this.mutate(store, seller, async (tx, where) => {
      const ids = referenceIds(categoryIds)
      if (
        ids.length &&
        (await tx.danhMucShop.count({
          where: { idCuaHang: store, idDanhMucShop: { in: ids } },
        })) !== ids.length
      )
        throw new BadRequestException({
          code: "INVALID_STORE_CATEGORY",
          message: "Danh mục hiển thị phải thuộc gian hàng",
        })
      await tx.cuaHang.update({
        where,
        data: { danhMucHienThi: categoryIds, updatedAt: new Date() },
        select: { idCuaHang: true },
      })
      return { categoryIds }
    })
  }

  /** S-009, R-07: người bán tạm đóng gian hàng; R-20: hủy đơn đang mở cùng giao dịch. */
  pause(store: bigint, seller: bigint) {
    return this.changeStatus(store, seller, "TamDong")
  }

  /** S-009, R-07: người bán mở lại gian hàng do mình tạm đóng; BiKhoa chỉ Admin gỡ. */
  resume(store: bigint, seller: bigint) {
    return this.changeStatus(store, seller, "HoatDong")
  }

  private async changeStatus(
    store: bigint,
    seller: bigint,
    target: BusinessStatus
  ) {
    const from: BusinessStatus = target === "TamDong" ? "HoatDong" : "TamDong"
    try {
      return await this.db.$transaction(
        async (tx) => {
          const where = { idCuaHang: store, idNguoiBan: seller }
          const current = await tx.cuaHang.findFirst({
            where,
            select: detailSelect,
          })
          if (!current) notFound()
          if (current.trangThai === "BiKhoa") conflict()
          if (current.trangThaiXacMinh !== "DaXacMinh") unverified()
          // Gọi lặp khi đã ở trạng thái đích: trả 200, không có tác dụng phụ.
          if (current.trangThai === target) return detail(current)
          if (current.trangThai !== from) conflict()
          const row = await tx.cuaHang.update({
            where: { ...where, trangThai: from },
            data: { trangThai: target, updatedAt: new Date() },
            select: detailSelect,
          })
          if (target === "TamDong")
            await this.closure.cancelOpenOrders(tx, store, "TamDong")
          return detail(row)
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      )
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ["P2034", "P2025"].includes(error.code)
      )
        conflict()
      throw error
    }
  }

  private async mutate<T>(
    store: bigint,
    seller: bigint,
    run: (
      tx: Prisma.TransactionClient,
      where: Prisma.CuaHangWhereUniqueInput,
      current: Prisma.CuaHangGetPayload<{ select: typeof appearanceSelect }>
    ) => Promise<T>
  ) {
    try {
      return await this.db.$transaction(
        async (tx) => {
          const where = { idCuaHang: store, idNguoiBan: seller }
          const current = await tx.cuaHang.findFirst({
            where,
            select: appearanceSelect,
          })
          if (!current) notFound()
          if (current.trangThai === "BiKhoa") conflict()
          return run(tx, { ...where, trangThai: { not: "BiKhoa" } }, current)
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      )
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ["P2034", "P2025"].includes(error.code)
      )
        conflict()
      throw error
    }
  }
}
