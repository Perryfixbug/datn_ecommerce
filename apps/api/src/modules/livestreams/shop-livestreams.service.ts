import { HttpException, HttpStatus, Injectable } from "@nestjs/common"
import type { z } from "zod"
import type {
  PublicLivestreamsGetLivestreamResponse,
  PublicLivestreamsListLivestreamCommentsResponse,
  PublicLivestreamsListLivestreamsQueryParams,
  PublicLivestreamsListLivestreamsResponse,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { RedisService } from "../../infrastructure/redis/redis.service.js"
import { publicStoreWhere } from "../shop-catalog/catalog-rules.js"
import {
  decodeCursor,
  encodeCursor,
  nextId,
} from "../shop-orders/order-values.js"
import { LiveStatusService } from "./live-status.service.js"
import { MediaServerService } from "./media-server.service.js"
import {
  COMMENT_INTERVAL_SECONDS,
  authorNames,
  commentQuery,
  conflict,
  invalid,
  liveProducts,
  notFound,
  sessionSelect,
  type SessionRow,
} from "./live-values.js"

export type PublicLivestreamQuery = z.infer<
  typeof PublicLivestreamsListLivestreamsQueryParams
>
type PublicLivestream = z.infer<typeof PublicLivestreamsGetLivestreamResponse>
type Summary = z.infer<
  typeof PublicLivestreamsListLivestreamsResponse
>["items"][number]

const DEFAULT_LIMIT = 20

/** Sản phẩm còn công khai với người xem (cùng điều kiện danh mục công khai). */
function visibleProduct(row: {
  trangThai: string
  deletedAt: Date | null
  moderationStatus: string
}) {
  return (
    row.trangThai === "Hien" &&
    row.deletedAt === null &&
    row.moderationStatus !== "TuChoi"
  )
}

/**
 * Xem livestream (C-067–C-069): danh sách phiên đang phát, trang xem và bình luận.
 * Chỉ gian hàng công khai; phiên chưa phát không hiển thị.
 */
@Injectable()
export class ShopLivestreamsService {
  constructor(
    private readonly db: PrismaService,
    private readonly redis: RedisService,
    private readonly status: LiveStatusService,
    private readonly media: MediaServerService
  ) {}

  private async stores(ids: bigint[]) {
    const rows = ids.length
      ? await this.db.cuaHang.findMany({
          where: { idCuaHang: { in: [...new Set(ids)] }, ...publicStoreWhere },
          select: {
            idCuaHang: true,
            maShop: true,
            tenShop: true,
            anh: true,
          },
        })
      : []
    return new Map(rows.map((row) => [row.idCuaHang, row]))
  }

  /** C-067: phiên đang phát của gian hàng công khai, mới bắt đầu trước. */
  async list(query: PublicLivestreamQuery) {
    const cursor = query.cursor ? decodeCursor(query.cursor, 2) : undefined
    if (cursor === null) invalid("cursor không hợp lệ")
    const store = query.storeId ? BigInt(query.storeId) : undefined
    const limit = query.limit ?? DEFAULT_LIMIT
    const rows = await this.db.phienLive.findMany({
      where: { trangThai: "DangPhat", idCuaHang: store },
      select: sessionSelect,
      orderBy: [{ batDauLuc: "desc" }, { idPhien: "desc" }],
    })
    const stores = await this.stores(rows.map((row) => row.idCuaHang))
    const visible = rows.filter((row) => stores.has(row.idCuaHang))
    const start = cursor
      ? visible.findIndex((row) => {
          const at = row.batDauLuc?.getTime() ?? 0
          const cursorAt = Number(cursor[0])
          return (
            at < cursorAt ||
            (at === cursorAt && row.idPhien < BigInt(cursor[1]!))
          )
        })
      : 0
    const page = start < 0 ? [] : visible.slice(start, start + limit)
    // Đồng bộ với máy chủ media (cache 10 giây) để phiên mất tín hiệu tự rời danh sách.
    const fresh: SessionRow[] = []
    for (const row of page) fresh.push(await this.status.refresh(row))
    const last = page[page.length - 1]
    return {
      nextCursor:
        start >= 0 && visible.length > start + limit && last
          ? encodeCursor([last.batDauLuc?.getTime() ?? 0, last.idPhien])
          : null,
      items: fresh
        .filter((row) => row.trangThai === "DangPhat")
        .map((row) => this.summary(row, stores.get(row.idCuaHang)!)),
    } satisfies z.infer<typeof PublicLivestreamsListLivestreamsResponse>
  }

  private summary(
    row: SessionRow,
    store: {
      idCuaHang: bigint
      maShop: string | null
      tenShop: string
      anh: string | null
    }
  ): Summary {
    return {
      streamId: row.idPhien.toString(),
      title: row.tieuDe,
      coverImageUrl: row.anhBia,
      viewerCount: row.trangThai === "DangPhat" ? row.luotXemHienTai : 0,
      startedAt: row.batDauLuc?.toISOString() ?? null,
      store: {
        storeId: store.idCuaHang.toString(),
        code: store.maShop,
        name: store.tenShop,
        imageUrl: store.anh,
      },
    }
  }

  /** Phiên người xem được thấy: đã bắt đầu và gian hàng công khai, ngược lại 404. */
  private async visible(id: bigint) {
    const row = await this.db.phienLive.findUnique({
      where: { idPhien: id },
      select: sessionSelect,
    })
    if (!row || row.trangThai === "ChuanBi") notFound()
    const store = (await this.stores([row.idCuaHang])).get(row.idCuaHang)
    if (!store) notFound()
    return { row, store }
  }

  /** C-068: trang xem. */
  async get(id: bigint): Promise<PublicLivestream> {
    const found = await this.visible(id)
    const row = await this.status.refresh(found.row)
    const live = row.trangThai === "DangPhat"
    const links = await this.db.sanPhamLive.findMany({
      where: { idPhien: id },
      select: { idPhien: true, idSanPham: true, thuTu: true },
    })
    const products =
      (await liveProducts(this.db, links, visibleProduct)).get(id) ?? []
    const pinned =
      row.idSanPhamGhim === null
        ? null
        : (products.find(
            (item) => item.productId === row.idSanPhamGhim!.toString()
          ) ?? null)
    return {
      ...this.summary(row, found.store),
      status: row.trangThai as PublicLivestream["status"],
      playback: live ? this.media.playback(id) : null,
      endedAt: row.ketThucLuc?.toISOString() ?? null,
      pinnedProduct: pinned,
      products,
    }
  }

  /** C-069: bình luận hiển thị, không gồm bình luận đã ẩn. */
  async comments(id: bigint, after: bigint | undefined) {
    await this.visible(id)
    const query = commentQuery(after)
    const rows = await this.db.binhLuanLive.findMany({
      where: {
        idPhien: id,
        daAn: false,
        ...(after === undefined ? {} : { idBinhLuan: { gt: after } }),
      },
      select: {
        idBinhLuan: true,
        idNguoiDung: true,
        noiDung: true,
        createdAt: true,
      },
      orderBy: query.orderBy,
      take: query.take,
    })
    const ordered = query.reverse ? rows.reverse() : rows
    const names = await authorNames(
      this.db,
      ordered.map((row) => row.idNguoiDung)
    )
    return {
      items: ordered.map((row) => ({
        commentId: row.idBinhLuan.toString(),
        authorName: names.get(row.idNguoiDung) ?? "***",
        content: row.noiDung,
        createdAt: row.createdAt.toISOString(),
      })),
    } satisfies z.infer<typeof PublicLivestreamsListLivestreamCommentsResponse>
  }

  /** C-069: người mua bình luận khi phiên đang phát; tối đa một bình luận mỗi 2 giây. */
  async comment(buyer: bigint, id: bigint, content: string, now = new Date()) {
    const { row } = await this.visible(id)
    if (row.trangThai !== "DangPhat")
      conflict("LIVESTREAM_NOT_LIVE", "Phiên livestream không còn phát")
    const allowed = await this.redis.reserveRecoveryRequest(
      `live-comment:${buyer}`,
      1,
      COMMENT_INTERVAL_SECONDS
    )
    if (!allowed)
      throw new HttpException(
        {
          code: "TOO_MANY_REQUESTS",
          message: "Bạn bình luận quá nhanh, vui lòng đợi giây lát",
        },
        HttpStatus.TOO_MANY_REQUESTS
      )
    const commentId = nextId()
    const text = content.trim()
    await this.db.binhLuanLive.create({
      data: {
        idBinhLuan: commentId,
        idPhien: id,
        idNguoiDung: buyer,
        noiDung: text,
        daAn: false,
        createdAt: now,
      },
    })
    const names = await authorNames(this.db, [buyer])
    return {
      commentId: commentId.toString(),
      authorName: names.get(buyer) ?? "***",
      content: text,
      createdAt: now.toISOString(),
    }
  }
}
