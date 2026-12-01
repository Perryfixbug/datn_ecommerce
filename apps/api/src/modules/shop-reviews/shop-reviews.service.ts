import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import type { z } from "zod"
import type {
  ShopOrderReviewsGetOrderReviewStatusResponse,
  ShopProductReviewsListProductReviewsQueryParams,
  ShopProductReviewsListProductReviewsResponse,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { Prisma } from "../../../generated/prisma/client.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { mediaPaths } from "../../common/media-path.js"
import { MediaService } from "../media/media.service.js"
import { NotificationWriter } from "../shop-notifications/notification-writer.service.js"
import {
  maskName,
  ratingSummary,
  reviewWindow,
  type RatingCounts,
} from "./review-rules.js"

export type ReviewQuery = z.infer<
  typeof ShopProductReviewsListProductReviewsQueryParams
>
export type ReviewInput = {
  rating: number
  content: string
  imageUrls?: string[]
}
type ReviewPage = z.infer<typeof ShopProductReviewsListProductReviewsResponse>
type PublicReview = ReviewPage["items"][number]
type Status = z.infer<typeof ShopOrderReviewsGetOrderReviewStatusResponse>
type OwnReview = NonNullable<Status["storeReview"]>
type Tx = Prisma.TransactionClient

const MAX_ID = 9223372036854775807n
const publicStore = {
  trangThai: "HoatDong",
  trangThaiXacMinh: "DaXacMinh",
} satisfies Prisma.CuaHangWhereInput

function bigintId(value: string, label = "ID") {
  const id = BigInt(value)
  if (id < 1n || id > MAX_ID)
    throw new BadRequestException({
      code: "VALIDATION_ERROR",
      message: `${label} vượt miền bigint`,
    })
  return id
}

// Cursor `<thời điểm>|<ReviewId>`; trả về thời điểm, idDonHang và (với đánh giá sản phẩm)
// idBienThe của đánh giá cuối trang trước.
function parseCursor(value: string | undefined, kind: "product" | "store") {
  if (!value) return null
  const [at, reviewId] = value.split("|")
  const parts = reviewId!.split(":")
  const valid =
    parts[0] === kind &&
    parts.length === (kind === "product" ? 4 : 3) &&
    parts.slice(1).every((part) => /^[1-9][0-9]{0,18}$/.test(part))
  const time = new Date(at!)
  if (!valid || Number.isNaN(time.getTime()))
    throw new BadRequestException({
      code: "VALIDATION_ERROR",
      message: "Cursor không hợp lệ",
    })
  return {
    at: time,
    orderId: bigintId(parts[1]!, "cursor"),
    variantId: kind === "product" ? bigintId(parts[3]!, "cursor") : null,
  }
}

function reply(text: string | null, at: Date | null) {
  return text !== null && at
    ? { content: text, repliedAt: at.toISOString() }
    : null
}

const reviewerSelect = {
  donHang: {
    select: {
      nguoiMua: { select: { nguoiDung: { select: { hoTen: true } } } },
    },
  },
} satisfies Prisma.DonHangRiengSelect

const ownProductSelect = {
  idDonHang: true,
  idCuaHang: true,
  idBienThe: true,
  soSao: true,
  noiDung: true,
  anh: true,
  thoiGianDanhGia: true,
  phanHoiShop: true,
  thoiGianPhanHoi: true,
} satisfies Prisma.DanhGiaSelect
const ownStoreSelect = {
  idDonHang: true,
  idCuaHang: true,
  soSao: true,
  noiDung: true,
  anh: true,
  thoiGianDanhGia: true,
  phanHoiShop: true,
  thoiGianPhanHoi: true,
} satisfies Prisma.DanhGiaCuaHangSelect

// Đánh giá sản phẩm lưu theo dòng biến thể (R-25): product:<orderId>:<storeId>:<variantId>.
function productReviewId(row: {
  idDonHang: bigint
  idCuaHang: bigint
  idBienThe: bigint
}) {
  return `product:${row.idDonHang}:${row.idCuaHang}:${row.idBienThe}`
}

function ownProductReview(
  row: Prisma.DanhGiaGetPayload<{ select: typeof ownProductSelect }>
): OwnReview {
  return {
    reviewId: productReviewId(row),
    rating: row.soSao,
    content: row.noiDung ?? "",
    imageUrls: row.anh,
    createdAt: row.thoiGianDanhGia.toISOString(),
    reply: reply(row.phanHoiShop, row.thoiGianPhanHoi),
  }
}

function ownStoreReview(
  row: Prisma.DanhGiaCuaHangGetPayload<{ select: typeof ownStoreSelect }>
): OwnReview {
  return {
    reviewId: `store:${row.idDonHang}:${row.idCuaHang}`,
    rating: row.soSao,
    content: row.noiDung,
    imageUrls: row.anh,
    createdAt: row.thoiGianDanhGia.toISOString(),
    reply: reply(row.phanHoiShop, row.thoiGianPhanHoi),
  }
}

function counts(rows: { soSao: number; _count: { _all: number } }[]) {
  const result: RatingCounts = {}
  for (const row of rows)
    if (row.soSao >= 1 && row.soSao <= 5)
      result[row.soSao as 1 | 2 | 3 | 4 | 5] = row._count._all
  return result
}

function pageCursor<T extends { thoiGianDanhGia: Date }>(
  rows: T[],
  limit: number,
  id: (row: T) => string
) {
  const last = rows.length > limit ? rows[limit - 1] : null
  return last ? `${last.thoiGianDanhGia.toISOString()}|${id(last)}` : null
}

const orderSelect = {
  trangThaiDon: true,
  thoiGianNhan: true,
  cuaHang: { select: { tenShop: true, idNguoiBan: true } },
  hoanHang: { select: { trangThai: true } },
  danhSachChiTietDonHang: {
    orderBy: { idBienThe: "asc" },
    select: {
      idBienThe: true,
      tenSanPham: true,
      tenBienThe: true,
      bienThe: {
        select: {
          idSanPham: true,
          anh: true,
          sanPham: { select: { anh: true } },
        },
      },
      danhGia: { select: ownProductSelect },
    },
  },
  danhGiaCuaHang: { select: ownStoreSelect },
} satisfies Prisma.DonHangRiengSelect
type OrderRow = Prisma.DonHangRiengGetPayload<{ select: typeof orderSelect }>

const BLOCKED = {
  NOT_COMPLETED: ["ORDER_NOT_COMPLETED", "Đơn shop chưa Hoàn thành"],
  EXPIRED: ["REVIEW_EXPIRED", "Đã quá hạn 30 ngày để đánh giá"],
  RETURN_IN_PROGRESS: [
    "RETURN_IN_PROGRESS",
    "Đơn shop đang có yêu cầu hoàn hàng",
  ],
} as const

function alreadyReviewed(): never {
  throw new ConflictException({
    code: "ALREADY_REVIEWED",
    message: "Đã gửi đánh giá; đánh giá không được sửa",
  })
}

@Injectable()
export class ShopReviewsService {
  constructor(
    private readonly db: PrismaService,
    private readonly notifications: NotificationWriter,
    private readonly media: MediaService
  ) {}

  /**
   * Ảnh đánh giá tải tạm chuyển vào anha/danh-gia/<mã đơn shop>/anh-<n>; mã đơn
   * đọc ngoài giao dịch, đơn không thuộc người mua thì không chuyển (giao dịch trả 404).
   */
  private async withReviewImages<T>(
    buyerId: bigint,
    key: { idDonHang: bigint; idCuaHang: bigint },
    input: ReviewInput,
    write: (input: ReviewInput) => Promise<T>
  ) {
    const order = await this.db.donHangRieng.findFirst({
      where: { ...key, donHang: { idNguoiMua: buyerId } },
      select: { maDonHangRieng: true },
    })
    const code = order?.maDonHangRieng
    const moves = code
      ? (input.imageUrls ?? []).map((url, index) => ({
          url,
          to: `${mediaPaths.review(code)}/anh-${index + 1}`,
        }))
      : []
    return this.media.commit(buyerId, moves, (resolve) =>
      write({
        ...input,
        ...(input.imageUrls
          ? { imageUrls: input.imageUrls.map((url) => resolve(url)) }
          : {}),
      })
    )
  }

  async listProductReviews(
    rawProductId: string,
    query: ReviewQuery
  ): Promise<ReviewPage> {
    const idSanPham = bigintId(rawProductId, "productId")
    const cursor = parseCursor(query.cursor, "product")
    return this.db.$transaction(
      async (tx) => {
        const product = await tx.sanPham.findFirst({
          where: {
            idSanPham,
            trangThai: "Hien",
            moderationStatus: { not: "TuChoi" },
            deletedAt: null,
            cuaHang: publicStore,
          },
          select: { idSanPham: true },
        })
        if (!product)
          throw new NotFoundException({
            code: "NOT_FOUND",
            message: "Không tìm thấy sản phẩm",
          })
        // Gộp đánh giá của mọi biến thể thuộc sản phẩm (R-25).
        const ofProduct: Prisma.DanhGiaWhereInput = {
          chiTietDonHang: { bienThe: { idSanPham } },
        }
        const filtered: Prisma.DanhGiaWhereInput = {
          ...ofProduct,
          soSao: query.rating,
          ...(query.withImages === true ? { anh: { isEmpty: false } } : {}),
        }
        const [rows, total, groups] = await Promise.all([
          tx.danhGia.findMany({
            where: {
              ...filtered,
              OR: cursor
                ? [
                    { thoiGianDanhGia: { lt: cursor.at } },
                    {
                      thoiGianDanhGia: cursor.at,
                      idDonHang: { lt: cursor.orderId },
                    },
                    {
                      thoiGianDanhGia: cursor.at,
                      idDonHang: cursor.orderId,
                      idBienThe: { lt: cursor.variantId! },
                    },
                  ]
                : undefined,
            },
            orderBy: [
              { thoiGianDanhGia: "desc" },
              { idDonHang: "desc" },
              { idBienThe: "desc" },
            ],
            take: query.limit + 1,
            select: {
              ...ownProductSelect,
              chiTietDonHang: {
                select: {
                  tenBienThe: true,
                  donHangRieng: { select: reviewerSelect },
                },
              },
            },
          }),
          tx.danhGia.count({ where: filtered }),
          tx.danhGia.groupBy({
            by: ["soSao"],
            where: ofProduct,
            _count: { _all: true },
          }),
        ])
        return {
          items: rows.slice(0, query.limit).map(
            (row): PublicReview => ({
              ...ownProductReview(row),
              reviewerName: maskName(
                row.chiTietDonHang.donHangRieng.donHang.nguoiMua.nguoiDung.hoTen
              ),
              variantName: row.chiTietDonHang.tenBienThe,
            })
          ),
          nextCursor: pageCursor(rows, query.limit, productReviewId),
          total,
          summary: ratingSummary(counts(groups)),
        }
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
    )
  }

  async listStoreReviews(
    rawStoreId: string,
    query: ReviewQuery
  ): Promise<ReviewPage> {
    const idCuaHang = bigintId(rawStoreId, "storeId")
    const cursor = parseCursor(query.cursor, "store")
    return this.db.$transaction(
      async (tx) => {
        const store = await tx.cuaHang.findFirst({
          where: { idCuaHang, ...publicStore },
          select: { idCuaHang: true },
        })
        if (!store)
          throw new NotFoundException({
            code: "NOT_FOUND",
            message: "Không tìm thấy gian hàng",
          })
        const filtered: Prisma.DanhGiaCuaHangWhereInput = {
          idCuaHang,
          soSao: query.rating,
          ...(query.withImages === true ? { anh: { isEmpty: false } } : {}),
        }
        const [rows, total, groups] = await Promise.all([
          tx.danhGiaCuaHang.findMany({
            where: {
              ...filtered,
              OR: cursor
                ? [
                    { thoiGianDanhGia: { lt: cursor.at } },
                    {
                      thoiGianDanhGia: cursor.at,
                      idDonHang: { lt: cursor.orderId },
                    },
                  ]
                : undefined,
            },
            orderBy: [{ thoiGianDanhGia: "desc" }, { idDonHang: "desc" }],
            take: query.limit + 1,
            select: {
              ...ownStoreSelect,
              donHangRieng: { select: reviewerSelect },
            },
          }),
          tx.danhGiaCuaHang.count({ where: filtered }),
          tx.danhGiaCuaHang.groupBy({
            by: ["soSao"],
            where: { idCuaHang },
            _count: { _all: true },
          }),
        ])
        return {
          items: rows.slice(0, query.limit).map(
            (row): PublicReview => ({
              ...ownStoreReview(row),
              reviewerName: maskName(
                row.donHangRieng.donHang.nguoiMua.nguoiDung.hoTen
              ),
              variantName: null,
            })
          ),
          nextCursor: pageCursor(
            rows,
            query.limit,
            (row) => `store:${row.idDonHang}:${row.idCuaHang}`
          ),
          total,
          summary: ratingSummary(counts(groups)),
        }
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
    )
  }

  async orderStatus(
    buyerId: bigint,
    rawOrderId: string,
    rawStoreId: string
  ): Promise<Status> {
    const key = this.key(rawOrderId, rawStoreId)
    const order = await this.order(this.db, buyerId, key)
    const window = this.window(order)
    return {
      orderId: key.idDonHang.toString(),
      storeId: key.idCuaHang.toString(),
      storeName: order.cuaHang.tenShop,
      canReview: window.canReview,
      reviewDeadline: window.deadline?.toISOString() ?? null,
      lines: order.danhSachChiTietDonHang.map((line) => ({
        productId: line.bienThe.idSanPham.toString(),
        variantId: line.idBienThe.toString(),
        productName: line.tenSanPham,
        variantName: line.tenBienThe,
        imageUrl: line.bienThe.anh ?? line.bienThe.sanPham.anh,
        review: line.danhGia ? ownProductReview(line.danhGia) : null,
      })),
      storeReview: order.danhGiaCuaHang
        ? ownStoreReview(order.danhGiaCuaHang)
        : null,
    }
  }

  async createProductReview(
    buyerId: bigint,
    rawOrderId: string,
    rawStoreId: string,
    input: ReviewInput & { variantId: string }
  ): Promise<OwnReview> {
    const key = this.key(rawOrderId, rawStoreId)
    const idBienThe = bigintId(input.variantId, "variantId")
    return this.withReviewImages(buyerId, key, input, (input) =>
      this.unique(() =>
        this.db.$transaction(async (tx) => {
          const order = await this.order(tx, buyerId, key)
          this.requireOpen(order)
          const line = order.danhSachChiTietDonHang.find(
            (item) => item.idBienThe === idBienThe
          )
          if (!line)
            throw new BadRequestException({
              code: "VARIANT_NOT_IN_ORDER",
              message: "Biến thể không thuộc đơn shop này",
            })
          if (line.danhGia) alreadyReviewed()
          const now = new Date()
          const row = await tx.danhGia.create({
            data: {
              ...key,
              idBienThe,
              soSao: input.rating,
              noiDung: input.content.trim(),
              anh: input.imageUrls ?? [],
              thoiGianDanhGia: now,
              updatedAt: now,
            },
            select: ownProductSelect,
          })
          const review = ownProductReview(row)
          await this.notifySeller(
            tx,
            order,
            key.idCuaHang,
            review.reviewId,
            now
          )
          return review
        })
      )
    )
  }

  async createStoreReview(
    buyerId: bigint,
    rawOrderId: string,
    rawStoreId: string,
    input: ReviewInput
  ): Promise<OwnReview> {
    const key = this.key(rawOrderId, rawStoreId)
    return this.withReviewImages(buyerId, key, input, (input) =>
      this.unique(() =>
        this.db.$transaction(async (tx) => {
          const order = await this.order(tx, buyerId, key)
          this.requireOpen(order)
          if (order.danhGiaCuaHang) alreadyReviewed()
          const now = new Date()
          const row = await tx.danhGiaCuaHang.create({
            data: {
              ...key,
              soSao: input.rating,
              noiDung: input.content.trim(),
              anh: input.imageUrls ?? [],
              thoiGianDanhGia: now,
              updatedAt: now,
            },
            select: ownStoreSelect,
          })
          const review = ownStoreReview(row)
          await this.notifySeller(
            tx,
            order,
            key.idCuaHang,
            review.reviewId,
            now
          )
          return review
        })
      )
    )
  }

  private key(orderId: string, storeId: string) {
    return {
      idDonHang: bigintId(orderId, "orderId"),
      idCuaHang: bigintId(storeId, "storeId"),
    }
  }

  // Đơn chính phải thuộc người mua trong phiên; đơn của người khác trả 404 (R-03).
  private async order(
    tx: Tx,
    buyerId: bigint,
    key: { idDonHang: bigint; idCuaHang: bigint }
  ): Promise<OrderRow> {
    const order = await tx.donHangRieng.findFirst({
      where: { ...key, donHang: { idNguoiMua: buyerId } },
      select: orderSelect,
    })
    if (!order)
      throw new NotFoundException({
        code: "NOT_FOUND",
        message: "Không tìm thấy đơn hàng",
      })
    return order
  }

  private window(order: OrderRow) {
    return reviewWindow(
      {
        trangThaiDon: order.trangThaiDon,
        thoiGianNhan: order.thoiGianNhan,
        returnStatus: order.hoanHang?.trangThai ?? null,
      },
      new Date()
    )
  }

  private requireOpen(order: OrderRow) {
    const { blocked } = this.window(order)
    if (blocked) {
      const [code, message] = BLOCKED[blocked]
      throw new ConflictException({ code, message })
    }
  }

  private notifySeller(
    tx: Tx,
    order: OrderRow,
    storeId: bigint,
    reviewId: string,
    now: Date
  ) {
    return this.notifications.notify(
      {
        userId: order.cuaHang.idNguoiBan,
        type: "HeThong",
        title: "Đánh giá mới",
        content: `${order.cuaHang.tenShop} vừa nhận một đánh giá mới`,
        target: { kind: "review", id: reviewId },
        storeId,
        sentAt: now,
      },
      tx
    )
  }

  // Gửi lặp đồng thời vi phạm khóa chính đánh giá → 409 thay vì 500.
  private async unique<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work()
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        alreadyReviewed()
      throw error
    }
  }
}
