import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import type { z } from "zod"
import type {
  PublicShortVideosGetShortVideoResponse,
  PublicShortVideosListShortVideosQueryParams,
  PublicShortVideosListShortVideosResponse,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import type { Prisma } from "../../../generated/prisma/client.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { liveProducts, visibleProduct } from "../livestreams/live-values.js"
import { publicStoreWhere } from "../shop-catalog/catalog-rules.js"
import { decodeCursor, encodeCursor } from "../shop-orders/order-values.js"

export type PublicShortVideoQuery = z.infer<
  typeof PublicShortVideosListShortVideosQueryParams
>
type PublicShortVideo = z.infer<typeof PublicShortVideosGetShortVideoResponse>

const DEFAULT_LIMIT = 20

const videoSelect = {
  idVideo: true,
  idCuaHang: true,
  tieuDe: true,
  moTa: true,
  videoUrl: true,
  anhBia: true,
  createdAt: true,
  cuaHang: {
    select: { idCuaHang: true, maShop: true, tenShop: true, anh: true },
  },
} satisfies Prisma.VideoNganSelect
type VideoRow = Prisma.VideoNganGetPayload<{ select: typeof videoSelect }>

/**
 * Xem video ngắn (C-070, C-071; R-10, R-23): chỉ video của gian hàng công khai, sản
 * phẩm gắn kèm chỉ gồm sản phẩm còn công khai. Không đếm lượt xem.
 */
@Injectable()
export class ShopShortVideosService {
  constructor(private readonly db: PrismaService) {}

  /** C-070: video mới đăng trước, phân trang bằng cursor (createdAt, videoId). */
  async list(query: PublicShortVideoQuery) {
    const cursor = query.cursor ? decodeCursor(query.cursor, 2) : undefined
    if (cursor === null)
      throw new BadRequestException({
        code: "VALIDATION_ERROR",
        message: "cursor không hợp lệ",
      })
    const limit = query.limit ?? DEFAULT_LIMIT
    const after: Prisma.VideoNganWhereInput = cursor
      ? {
          OR: [
            { createdAt: { lt: new Date(Number(cursor[0])) } },
            {
              createdAt: new Date(Number(cursor[0])),
              idVideo: { lt: BigInt(cursor[1]!) },
            },
          ],
        }
      : {}
    // Lấy dư một bản ghi để biết còn trang sau.
    const rows = await this.db.videoNgan.findMany({
      where: {
        ...after,
        ...(query.storeId ? { idCuaHang: BigInt(query.storeId) } : {}),
        cuaHang: publicStoreWhere,
      },
      select: videoSelect,
      orderBy: [{ createdAt: "desc" }, { idVideo: "desc" }],
      take: limit + 1,
    })
    const page = rows.slice(0, limit)
    const last = page[page.length - 1]
    return {
      nextCursor:
        rows.length > limit && last
          ? encodeCursor([last.createdAt.getTime(), last.idVideo])
          : null,
      items: await this.present(page),
    } satisfies z.infer<typeof PublicShortVideosListShortVideosResponse>
  }

  /** C-071: chi tiết video; video đã gỡ hoặc gian hàng không công khai trả 404. */
  async get(id: bigint): Promise<PublicShortVideo> {
    const row = await this.db.videoNgan.findFirst({
      where: { idVideo: id, cuaHang: publicStoreWhere },
      select: videoSelect,
    })
    if (!row)
      throw new NotFoundException({
        code: "NOT_FOUND",
        message: "Không tìm thấy video",
      })
    const [item] = await this.present([row])
    return item!
  }

  private async present(rows: VideoRow[]): Promise<PublicShortVideo[]> {
    if (!rows.length) return []
    const links = await this.db.sanPhamVideo.findMany({
      where: { idVideo: { in: rows.map((row) => row.idVideo) } },
      select: { idVideo: true, idSanPham: true, thuTu: true },
    })
    const products = await liveProducts(
      this.db,
      links,
      (link) => link.idVideo,
      visibleProduct
    )
    return rows.map((row) => ({
      videoId: row.idVideo.toString(),
      title: row.tieuDe,
      caption: row.moTa,
      videoUrl: row.videoUrl,
      coverImageUrl: row.anhBia,
      createdAt: row.createdAt.toISOString(),
      store: {
        storeId: row.cuaHang.idCuaHang.toString(),
        code: row.cuaHang.maShop,
        name: row.cuaHang.tenShop,
        imageUrl: row.cuaHang.anh ?? null,
      },
      products: products.get(row.idVideo) ?? [],
    }))
  }
}
