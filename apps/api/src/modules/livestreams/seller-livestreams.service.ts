import { Injectable, NotFoundException } from "@nestjs/common"
import type { z } from "zod"
import type {
  SellerLivestreamsCreateBody,
  SellerLivestreamsGetLivestreamResponse,
  SellerLivestreamsListCommentsResponse,
  SellerLivestreamsListQueryParams,
  SellerLivestreamsListResponse,
  SellerLivestreamsSetProductsBody,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { Prisma } from "../../../generated/prisma/client.js"
import { mediaPaths } from "../../common/media-path.js"
import { storeId as parseId } from "../../common/store-id.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { MediaService } from "../media/media.service.js"
import {
  canSell,
  findOwnedStore,
} from "../seller-account/seller-store-access.js"
import {
  decodeCursor,
  encodeCursor,
  nextId,
} from "../shop-orders/order-values.js"
import { LiveStatusService } from "./live-status.service.js"
import { MediaServerService } from "./media-server.service.js"
import {
  INGEST_PROFILE,
  MAX_VIDEO_HEIGHT,
  authorNames,
  commentQuery,
  conflict,
  ended,
  invalid,
  liveProducts,
  newStreamKey,
  notFound,
  sessionSelect,
  type SessionRow,
} from "./live-values.js"

export type LivestreamInput = z.infer<typeof SellerLivestreamsCreateBody>
export type LivestreamProductsInput = z.infer<
  typeof SellerLivestreamsSetProductsBody
>
export type LivestreamListQuery = z.infer<
  typeof SellerLivestreamsListQueryParams
>
type SellerLivestream = z.infer<typeof SellerLivestreamsGetLivestreamResponse>
type Tx = Prisma.TransactionClient

const DEFAULT_LIMIT = 20

function notSelling(): never {
  conflict(
    "STORE_NOT_SELLING",
    "Gian hàng chưa được duyệt hoặc không hoạt động"
  )
}

/**
 * Livestream của gian hàng (S-055–S-058) qua MediaMTX (R-26). Người bán tạo phiên, phát
 * bằng OBS hoặc camera trình duyệt rồi bấm bắt đầu; API cấp stream key riêng cho phiên,
 * hỏi trạng thái máy chủ media, lưu sản phẩm giới thiệu và bình luận. Không lưu video.
 */
@Injectable()
export class SellerLivestreamsService {
  constructor(
    private readonly db: PrismaService,
    private readonly media: MediaService,
    private readonly mediaServer: MediaServerService,
    private readonly status: LiveStatusService
  ) {}

  async list(store: bigint, seller: bigint, query: LivestreamListQuery) {
    await findOwnedStore(this.db, store, seller)
    const cursor = query.cursor ? decodeCursor(query.cursor, 2) : undefined
    if (cursor === null) invalid("cursor không hợp lệ")
    const limit = query.limit ?? DEFAULT_LIMIT
    const rows = await this.db.phienLive.findMany({
      where: { idCuaHang: store },
      select: sessionSelect,
      orderBy: [{ createdAt: "desc" }, { idPhien: "desc" }],
    })
    // Số phiên mỗi gian hàng nhỏ: phân trang trong bộ nhớ theo (createdAt, idPhien).
    const start = cursor
      ? rows.findIndex((row) => {
          const at = row.createdAt.getTime()
          const cursorAt = Number(cursor[0])
          return (
            at < cursorAt ||
            (at === cursorAt && row.idPhien < BigInt(cursor[1]!))
          )
        })
      : 0
    const page = start < 0 ? [] : rows.slice(start, start + limit)
    const last = page[page.length - 1]
    return {
      nextCursor:
        start >= 0 && rows.length > start + limit && last
          ? encodeCursor([last.createdAt.getTime(), last.idPhien])
          : null,
      items: await this.present(this.db, page),
    } satisfies z.infer<typeof SellerLivestreamsListResponse>
  }

  /** S-055: tạo phiên ChuanBi kèm stream key riêng. */
  async create(
    store: bigint,
    seller: bigint,
    input: LivestreamInput,
    now = new Date()
  ) {
    const shop = await findOwnedStore(this.db, store, seller)
    if (!canSell(shop)) notSelling()
    await this.ensureNoneOpen(this.db, store)
    this.mediaServer.ensureConfigured()
    const id = nextId()
    const code = await this.db.cuaHang.findUnique({
      where: { idCuaHang: store },
      select: { maShop: true },
    })
    const moves = code?.maShop
      ? [
          {
            url: input.coverImageUrl,
            to: `${mediaPaths.live(code.maShop, id.toString())}/anh-bia`,
          },
        ]
      : []
    return this.media.commit(seller, moves, (resolve) =>
      this.write(store, seller, async (tx) => {
        await this.ensureNoneOpen(tx, store)
        const products = await this.checkProducts(
          tx,
          store,
          input.productIds ?? []
        )
        await tx.phienLive.create({
          data: {
            idPhien: id,
            idCuaHang: store,
            tieuDe: input.title.trim(),
            anhBia: resolve(input.coverImageUrl),
            nguonPhat: input.source,
            khoaPhat: newStreamKey(),
            trangThai: "ChuanBi",
            luotXemHienTai: 0,
            luotXemCaoNhat: 0,
            createdAt: now,
            updatedAt: now,
          },
        })
        await this.link(tx, store, id, products)
        return this.read(tx, store, id)
      })
    )
  }

  async get(store: bigint, seller: bigint, id: bigint) {
    await findOwnedStore(this.db, store, seller)
    const row = await this.session(this.db, store, id)
    const [item] = await this.present(this.db, [await this.status.refresh(row)])
    return item!
  }

  /** Server URL, stream key (OBS) và URL WHIP (camera trình duyệt) của phiên. */
  async ingest(store: bigint, seller: bigint, id: bigint) {
    await findOwnedStore(this.db, store, seller)
    const row = await this.session(this.db, store, id)
    if (row.trangThai === "DaKetThuc") ended()
    const key = await this.db.phienLive.findUnique({
      where: { idPhien: id },
      select: { khoaPhat: true },
    })
    return { ...this.mediaServer.ingest(id, key!.khoaPhat), ...INGEST_PROFILE }
  }

  /** S-055: mở phiên cho người xem khi máy chủ media đã nhận luồng không quá 720p. */
  async start(store: bigint, seller: bigint, id: bigint, now = new Date()) {
    const shop = await findOwnedStore(this.db, store, seller)
    const row = await this.session(this.db, store, id)
    if (row.trangThai === "DangPhat") return this.get(store, seller, id)
    if (row.trangThai === "DaKetThuc") ended()
    if (!canSell(shop)) notSelling()
    const state = await this.mediaServer.state(id)
    if (!state.live)
      conflict(
        "STREAM_NOT_RECEIVED",
        "Chưa nhận được tín hiệu phát. Hãy bắt đầu phát từ OBS hoặc camera rồi thử lại."
      )
    if (state.height !== null && state.height > MAX_VIDEO_HEIGHT) {
      await this.mediaServer.kick(id)
      conflict(
        "STREAM_QUALITY_EXCEEDED",
        "Luồng phát vượt 720p. Hãy đặt độ phân giải 1280×720 rồi phát lại."
      )
    }
    const started = await this.db.phienLive.updateMany({
      where: { idPhien: id, idCuaHang: store, trangThai: "ChuanBi" },
      data: {
        trangThai: "DangPhat",
        batDauLuc: now,
        luotXemHienTai: state.viewerCount,
        luotXemCaoNhat: state.viewerCount,
        matTinHieuLuc: null,
        updatedAt: now,
      },
    })
    if (!started.count)
      conflict("CONFLICT", "Dữ liệu vừa thay đổi. Vui lòng tải lại.")
    return this.get(store, seller, id)
  }

  /** S-056: thay danh sách sản phẩm và sản phẩm ghim. */
  async setProducts(
    store: bigint,
    seller: bigint,
    id: bigint,
    input: LivestreamProductsInput,
    now = new Date()
  ) {
    return this.write(store, seller, async (tx) => {
      const row = await this.session(tx, store, id)
      if (row.trangThai === "DaKetThuc") ended()
      const products = await this.checkProducts(tx, store, input.productIds)
      const pinned =
        input.pinnedProductId === undefined || input.pinnedProductId === null
          ? null
          : parseId(input.pinnedProductId)
      if (pinned !== null && !products.includes(pinned))
        invalid("Sản phẩm ghim phải nằm trong danh sách sản phẩm của phiên")
      await tx.sanPhamLive.deleteMany({ where: { idPhien: id } })
      await this.link(tx, store, id, products)
      await tx.phienLive.update({
        where: { idPhien: id },
        data: { idSanPhamGhim: pinned, updatedAt: now },
      })
      return this.read(tx, store, id)
    })
  }

  /** S-057: bình luận của phiên, gồm cả bình luận đã ẩn. */
  async comments(
    store: bigint,
    seller: bigint,
    id: bigint,
    after: bigint | undefined
  ) {
    await findOwnedStore(this.db, store, seller)
    await this.session(this.db, store, id)
    const query = commentQuery(after)
    const rows = await this.db.binhLuanLive.findMany({
      where: {
        idPhien: id,
        ...(after === undefined ? {} : { idBinhLuan: { gt: after } }),
      },
      select: {
        idBinhLuan: true,
        idNguoiDung: true,
        noiDung: true,
        daAn: true,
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
        hidden: row.daAn,
        createdAt: row.createdAt.toISOString(),
      })),
    } satisfies z.infer<typeof SellerLivestreamsListCommentsResponse>
  }

  /** S-057: ẩn bình luận; ẩn lại vẫn thành công. */
  async hideComment(
    store: bigint,
    seller: bigint,
    id: bigint,
    commentId: bigint,
    now = new Date()
  ) {
    await findOwnedStore(this.db, store, seller)
    await this.session(this.db, store, id)
    const comment = await this.db.binhLuanLive.findFirst({
      where: { idBinhLuan: commentId, idPhien: id },
      select: { daAn: true },
    })
    if (!comment)
      throw new NotFoundException({
        code: "NOT_FOUND",
        message: "Không tìm thấy bình luận của phiên",
      })
    if (comment.daAn) return
    await this.db.binhLuanLive.updateMany({
      where: { idBinhLuan: commentId, idPhien: id },
      data: { daAn: true, anLuc: now },
    })
  }

  /** S-058: kết thúc phiên (stream key hết hiệu lực) và ngắt luồng đang phát. */
  async end(store: bigint, seller: bigint, id: bigint, now = new Date()) {
    await findOwnedStore(this.db, store, seller)
    const row = await this.session(this.db, store, id)
    if (row.trangThai === "DaKetThuc") ended()
    await this.status.finish(row, now)
    return this.read(this.db, store, id)
  }

  private async ensureNoneOpen(db: Pick<Tx, "phienLive">, store: bigint) {
    const open = await db.phienLive.findFirst({
      where: { idCuaHang: store, trangThai: { not: "DaKetThuc" } },
      select: { idPhien: true },
    })
    if (open)
      conflict(
        "LIVESTREAM_ALREADY_OPEN",
        "Gian hàng đang có phiên livestream chưa kết thúc"
      )
  }

  private async session(
    db: Pick<Tx, "phienLive">,
    store: bigint,
    id: bigint
  ): Promise<SessionRow> {
    const row = await db.phienLive.findFirst({
      where: { idPhien: id, idCuaHang: store },
      select: sessionSelect,
    })
    if (!row) notFound()
    return row
  }

  /** Sản phẩm không trùng, thuộc gian hàng, chưa xóa và đang hiển thị (400 nếu sai). */
  private async checkProducts(tx: Tx, store: bigint, ids: string[]) {
    const products = ids.map(parseId)
    if (new Set(products).size !== products.length)
      invalid("Danh sách sản phẩm bị trùng")
    if (!products.length) return products
    const rows = await tx.sanPham.findMany({
      where: {
        idSanPham: { in: products },
        idCuaHang: store,
        deletedAt: null,
        trangThai: "Hien",
        moderationStatus: { not: "TuChoi" },
      },
      select: { idSanPham: true },
    })
    if (rows.length !== products.length)
      invalid("Sản phẩm không thuộc cửa hàng, đã xóa hoặc không hiển thị")
    return products
  }

  private async link(tx: Tx, store: bigint, id: bigint, products: bigint[]) {
    for (const [index, product] of products.entries())
      await tx.sanPhamLive.create({
        data: {
          idPhien: id,
          idSanPham: product,
          idCuaHang: store,
          thuTu: index,
        },
      })
  }

  private async read(db: Tx, store: bigint, id: bigint) {
    const row = await this.session(db, store, id)
    const [item] = await this.present(db, [row])
    return item!
  }

  private async present(
    db: Pick<
      Tx,
      "sanPhamLive" | "binhLuanLive" | "sanPham" | "bienThe" | "nguoiDung"
    >,
    rows: SessionRow[]
  ): Promise<SellerLivestream[]> {
    if (!rows.length) return []
    const ids = rows.map((row) => row.idPhien)
    const links = await db.sanPhamLive.findMany({
      where: { idPhien: { in: ids } },
      select: { idPhien: true, idSanPham: true, thuTu: true },
    })
    const products = await liveProducts(db, links)
    const counts = await Promise.all(
      ids.map((id) => db.binhLuanLive.count({ where: { idPhien: id } }))
    )
    return rows.map((row, index) => ({
      streamId: row.idPhien.toString(),
      title: row.tieuDe,
      coverImageUrl: row.anhBia,
      source: row.nguonPhat as SellerLivestream["source"],
      status: row.trangThai as SellerLivestream["status"],
      pinnedProductId: row.idSanPhamGhim?.toString() ?? null,
      viewerCount: row.trangThai === "DangPhat" ? row.luotXemHienTai : 0,
      peakViewerCount: row.luotXemCaoNhat,
      commentCount: counts[index] ?? 0,
      startedAt: row.batDauLuc?.toISOString() ?? null,
      endedAt: row.ketThucLuc?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      products: products.get(row.idPhien) ?? [],
    }))
  }

  /** Ghi khi gian hàng đang được bán; xung đột ghi đồng thời trả 409. */
  private async write<T>(
    store: bigint,
    seller: bigint,
    run: (tx: Tx) => Promise<T>
  ) {
    try {
      return await this.db.$transaction(
        async (tx) => {
          const shop = await findOwnedStore(tx, store, seller)
          if (!canSell(shop)) notSelling()
          return run(tx)
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      )
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ["P2002", "P2003", "P2025", "P2034"].includes(error.code)
      )
        conflict("CONFLICT", "Dữ liệu vừa thay đổi. Vui lòng tải lại.")
      throw error
    }
  }
}
