import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import type { z } from "zod"
import type {
  SellerShortVideosCreateBody,
  SellerShortVideosGetShortVideoResponse,
  SellerShortVideosListQueryParams,
  SellerShortVideosListResponse,
  SellerShortVideosUpdateBody,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { Prisma } from "../../../generated/prisma/client.js"
import { storeId as parseId } from "../../common/store-id.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { mediaPaths } from "../../common/media-path.js"
import { MediaService } from "../media/media.service.js"
import { CloudinaryConfigService } from "../media/cloudinary-config.service.js"
import { videoStillUrl } from "../../common/cloudinary-url.js"
import {
  canSell,
  findOwnedStore,
} from "../seller-account/seller-store-access.js"
import {
  decodeCursor,
  encodeCursor,
  nextId,
} from "../shop-orders/order-values.js"

export type ShortVideoInput = z.infer<typeof SellerShortVideosCreateBody>
export type ShortVideoUpdate = z.infer<typeof SellerShortVideosUpdateBody>
export type ShortVideoListQuery = z.infer<
  typeof SellerShortVideosListQueryParams
>
type ShortVideo = z.infer<typeof SellerShortVideosGetShortVideoResponse>
type ShortVideoList = z.infer<typeof SellerShortVideosListResponse>
type Tx = Prisma.TransactionClient

const DEFAULT_LIMIT = 20

const videoSelect = {
  idVideo: true,
  tieuDe: true,
  moTa: true,
  videoUrl: true,
  anhBia: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.VideoNganSelect
type VideoRow = Prisma.VideoNganGetPayload<{ select: typeof videoSelect }>

function invalid(message: string): never {
  throw new BadRequestException({ code: "VALIDATION_ERROR", message })
}

function notFound(): never {
  throw new NotFoundException({
    code: "NOT_FOUND",
    message: "Không tìm thấy video ngắn của gian hàng",
  })
}

function conflict(code: string, message: string): never {
  throw new ConflictException({ code, message })
}

function imageOf(product: { anh: string | null; details: unknown }) {
  const details = (product.details ?? {}) as { imageUrls?: unknown }
  const first = Array.isArray(details.imageUrls)
    ? details.imageUrls.find((url) => typeof url === "string")
    : undefined
  return (first as string | undefined) ?? product.anh ?? null
}

/** Mô tả rỗng lưu null như "bỏ trống hoặc null nếu không có". */
function caption(value: string | null | undefined) {
  if (value === undefined) return undefined
  return value === null || value.trim() === "" ? null : value
}

/**
 * Video ngắn của gian hàng (S-059–S-061, R-10, R-23): công bố ngay, gắn tối đa 6 sản
 * phẩm cùng gian hàng, gỡ là xóa cứng; không đếm lượt xem.
 */
@Injectable()
export class SellerShortVideosService {
  constructor(
    private readonly db: PrismaService,
    private readonly media: MediaService,
    private readonly cloudinary: CloudinaryConfigService
  ) {}

  /** Khung hình giây 1 của video Cloudinary hệ thống; video ngoài thì 400. */
  private derivedCover(videoUrl: string) {
    const still = videoStillUrl(videoUrl, this.cloudinary.get())
    if (!still)
      throw new BadRequestException({
        code: "COVER_IMAGE_REQUIRED",
        message: "Video ngoài hệ thống cần ảnh bìa",
      })
    return still
  }

  /** Video/ảnh bìa tải tạm chuyển vào anha/cua-hang/<mã shop>/video/<id>/video|anh-bia. */
  private async videoMoves(
    store: bigint,
    seller: bigint,
    id: bigint,
    input: { videoUrl?: string; coverImageUrl?: string | null }
  ) {
    const shop = await this.db.cuaHang.findFirst({
      where: { idCuaHang: store, idNguoiBan: seller },
      select: { maShop: true },
    })
    if (!shop?.maShop) return []
    const base = mediaPaths.video(shop.maShop, id.toString())
    return [
      { url: input.videoUrl, to: `${base}/video` },
      { url: input.coverImageUrl, to: `${base}/anh-bia` },
    ]
  }

  async list(
    store: bigint,
    seller: bigint,
    query: ShortVideoListQuery
  ): Promise<ShortVideoList> {
    await findOwnedStore(this.db, store, seller)
    const cursor = query.cursor ? decodeCursor(query.cursor, 2) : undefined
    if (cursor === null) invalid("cursor không hợp lệ")
    const limit = query.limit ?? DEFAULT_LIMIT
    const rows = await this.db.videoNgan.findMany({
      where: { idCuaHang: store },
      select: videoSelect,
      orderBy: [{ createdAt: "desc" }, { idVideo: "desc" }],
    })
    // Tìm theo tiêu đề không phân biệt hoa thường; số video mỗi gian hàng nhỏ nên lọc
    // và phân trang trong bộ nhớ để total và cursor dùng cùng phạm vi.
    const search = query.search?.trim().toLowerCase()
    const matched = search
      ? rows.filter((row) => row.tieuDe.toLowerCase().includes(search))
      : rows
    const start = cursor
      ? matched.findIndex((row) => {
          const at = row.createdAt.getTime()
          const cursorAt = Number(cursor[0])
          return (
            at < cursorAt ||
            (at === cursorAt && row.idVideo < BigInt(cursor[1]!))
          )
        })
      : 0
    const page = start < 0 ? [] : matched.slice(start, start + limit)
    const last = page[page.length - 1]
    return {
      nextCursor:
        start >= 0 && matched.length > start + limit && last
          ? encodeCursor([last.createdAt.getTime(), last.idVideo])
          : null,
      total: matched.length,
      items: await this.present(this.db, store, page),
    }
  }

  async get(store: bigint, seller: bigint, id: bigint) {
    await findOwnedStore(this.db, store, seller)
    return this.read(this.db, store, id)
  }

  async create(
    store: bigint,
    seller: bigint,
    raw: ShortVideoInput,
    now = new Date()
  ) {
    // ID sinh trước giao dịch để đặt thư mục video trước khi ghi.
    const id = nextId()
    const moves = await this.videoMoves(store, seller, id, raw)
    return this.media.commit(seller, moves, (resolve) => {
      const input = {
        ...raw,
        videoUrl: resolve(raw.videoUrl),
        coverImageUrl: resolve(raw.coverImageUrl),
      }
      return this.write(store, seller, async (tx) => {
        // Ảnh bìa lấy từ URL video cuối cùng (sau khi chuyển khỏi thư mục tạm).
        const cover = input.coverImageUrl ?? this.derivedCover(input.videoUrl)
        const products = await this.checkProducts(
          tx,
          store,
          input.productIds ?? [],
          []
        )
        await tx.videoNgan.create({
          data: {
            idVideo: id,
            idCuaHang: store,
            tieuDe: input.title,
            moTa: caption(input.caption) ?? null,
            videoUrl: input.videoUrl,
            anhBia: cover,
            createdAt: now,
            updatedAt: now,
          },
        })
        await this.link(tx, store, id, products)
        return this.read(tx, store, id)
      })
    })
  }

  async update(
    store: bigint,
    seller: bigint,
    id: bigint,
    raw: ShortVideoUpdate,
    now = new Date()
  ) {
    const moves = await this.videoMoves(store, seller, id, raw)
    return this.media.commit(seller, moves, (resolve) => {
      const input = {
        ...raw,
        videoUrl: resolve(raw.videoUrl),
        coverImageUrl: resolve(raw.coverImageUrl),
      }
      return this.write(store, seller, async (tx) => {
        const current = await tx.videoNgan.findFirst({
          where: { idVideo: id, idCuaHang: store },
          select: { idVideo: true, videoUrl: true, anhBia: true },
        })
        if (!current) notFound()
        const cover = this.nextCover(current, input)
        if (input.productIds !== undefined) {
          const tagged = await tx.sanPhamVideo.findMany({
            where: { idVideo: id },
            select: { idSanPham: true },
          })
          const products = await this.checkProducts(
            tx,
            store,
            input.productIds,
            tagged.map((row) => row.idSanPham)
          )
          await tx.sanPhamVideo.deleteMany({ where: { idVideo: id } })
          await this.link(tx, store, id, products)
        }
        await tx.videoNgan.update({
          where: { idVideo: id },
          data: {
            tieuDe: input.title,
            moTa: caption(input.caption),
            videoUrl: input.videoUrl,
            anhBia: cover,
            updatedAt: now,
          },
        })
        return this.read(tx, store, id)
      })
    })
  }

  /**
   * Ảnh bìa khi sửa: null thì lấy khung hình từ video mới/hiện tại; không gửi thì
   * giữ nguyên, trừ khi ảnh bìa đang là khung hình tự lấy của video cũ và video đổi.
   */
  private nextCover(
    current: { videoUrl: string; anhBia: string },
    input: { videoUrl?: string; coverImageUrl?: string | null }
  ) {
    const video = input.videoUrl ?? current.videoUrl
    if (input.coverImageUrl === null) return this.derivedCover(video)
    if (input.coverImageUrl !== undefined) return input.coverImageUrl
    const config = this.cloudinary.get()
    if (
      input.videoUrl !== undefined &&
      current.anhBia === videoStillUrl(current.videoUrl, config)
    )
      return videoStillUrl(video, config) ?? undefined
    return undefined
  }

  /** S-061: xóa cứng video và liên kết sản phẩm (R-23); gọi lặp trả 404. */
  async remove(store: bigint, seller: bigint, id: bigint) {
    await findOwnedStore(this.db, store, seller)
    await this.db.$transaction(async (tx) => {
      const current = await tx.videoNgan.findFirst({
        where: { idVideo: id, idCuaHang: store },
        select: { idVideo: true },
      })
      if (!current) notFound()
      await tx.sanPhamVideo.deleteMany({ where: { idVideo: id } })
      await tx.videoNgan.deleteMany({
        where: { idVideo: id, idCuaHang: store },
      })
    })
  }

  /**
   * Sản phẩm gắn kèm: không trùng, thuộc gian hàng, chưa xóa (400); sản phẩm Khoa mới gắn
   * trả 409, sản phẩm đã gắn từ trước rồi bị khóa thì giữ được (S-060).
   */
  private async checkProducts(
    tx: Tx,
    store: bigint,
    ids: string[],
    alreadyTagged: bigint[]
  ) {
    const products = ids.map(parseId)
    if (new Set(products).size !== products.length)
      invalid("Danh sách sản phẩm bị trùng")
    if (!products.length) return products
    const rows = await tx.sanPham.findMany({
      where: { idSanPham: { in: products }, idCuaHang: store, deletedAt: null },
      select: { idSanPham: true, trangThai: true },
    })
    if (rows.length !== products.length)
      invalid("Sản phẩm không thuộc cửa hàng hoặc đã bị xóa")
    const kept = new Set(alreadyTagged)
    if (
      rows.some((row) => row.trangThai === "Khoa" && !kept.has(row.idSanPham))
    )
      conflict("PRODUCT_LOCKED", "Không gắn được sản phẩm đang bị khóa")
    return products
  }

  private async link(tx: Tx, store: bigint, video: bigint, products: bigint[]) {
    for (const [index, product] of products.entries())
      await tx.sanPhamVideo.create({
        data: {
          idVideo: video,
          idSanPham: product,
          idCuaHang: store,
          thuTu: index,
        },
      })
  }

  private async read(
    db: Pick<Tx, "videoNgan" | "sanPhamVideo" | "sanPham">,
    store: bigint,
    id: bigint
  ) {
    const row = await db.videoNgan.findFirst({
      where: { idVideo: id, idCuaHang: store },
      select: videoSelect,
    })
    if (!row) notFound()
    const [item] = await this.present(db, store, [row])
    return item!
  }

  private async present(
    db: Pick<Tx, "sanPhamVideo" | "sanPham">,
    store: bigint,
    rows: VideoRow[]
  ): Promise<ShortVideo[]> {
    if (!rows.length) return []
    const links = await db.sanPhamVideo.findMany({
      where: { idVideo: { in: rows.map((row) => row.idVideo) } },
      select: { idVideo: true, idSanPham: true, thuTu: true },
      orderBy: [{ idVideo: "asc" }, { thuTu: "asc" }],
    })
    const products = links.length
      ? await db.sanPham.findMany({
          where: {
            idSanPham: { in: [...new Set(links.map((l) => l.idSanPham))] },
            idCuaHang: store,
          },
          select: {
            idSanPham: true,
            tenSanPham: true,
            anh: true,
            details: true,
            trangThai: true,
          },
        })
      : []
    const byId = new Map(products.map((row) => [row.idSanPham, row]))
    return rows.map((row) => ({
      videoId: row.idVideo.toString(),
      title: row.tieuDe,
      caption: row.moTa,
      videoUrl: row.videoUrl,
      coverImageUrl: row.anhBia,
      products: links
        .filter((link) => link.idVideo === row.idVideo)
        .sort((a, b) => a.thuTu - b.thuTu)
        .flatMap((link) => {
          const product = byId.get(link.idSanPham)
          if (!product) return []
          return [
            {
              productId: product.idSanPham.toString(),
              name: product.tenSanPham,
              imageUrl: imageOf(product),
              status: product.trangThai as "Hien" | "An" | "Khoa",
            },
          ]
        }),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }))
  }

  /** Ghi khi gian hàng đã duyệt và đang hoạt động (409 nếu không, S-059/S-060). */
  private async write<T>(
    store: bigint,
    seller: bigint,
    run: (tx: Tx) => Promise<T>
  ) {
    try {
      return await this.db.$transaction(
        async (tx) => {
          const shop = await findOwnedStore(tx, store, seller)
          if (!canSell(shop))
            conflict(
              "STORE_NOT_SELLING",
              "Gian hàng chưa được duyệt hoặc không hoạt động"
            )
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
