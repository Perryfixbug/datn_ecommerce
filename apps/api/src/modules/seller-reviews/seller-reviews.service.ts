import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import type { z } from "zod"
import type {
  SellerStoreReviewsListSellerReviewsQueryParams,
  SellerStoreReviewsListSellerReviewsResponse,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { Prisma } from "../../../generated/prisma/client.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { findOwnedStore } from "../seller-account/seller-store-access.js"
import { NotificationWriter } from "../shop-notifications/notification-writer.service.js"
import {
  ratingSummary,
  type RatingCounts,
} from "../shop-reviews/review-rules.js"

export type SellerReviewQuery = z.infer<
  typeof SellerStoreReviewsListSellerReviewsQueryParams
>
type Page = z.infer<typeof SellerStoreReviewsListSellerReviewsResponse>
type SellerReview = Page["items"][number]
type Tx = Prisma.TransactionClient

const MAX_ID = 9223372036854775807n
const ID = /^[1-9][0-9]{0,18}$/

// ReviewId: product:<orderId>:<storeId>:<variantId> (R-25).
type ReviewKey = {
  idDonHang: bigint
  idCuaHang: bigint
  idBienThe: bigint
}

function parseReviewId(value: string): ReviewKey | null {
  const [kind, ...parts] = value.split(":")
  const valid =
    kind === "product" &&
    parts.length === 3 &&
    parts.every((part) => ID.test(part) && BigInt(part) <= MAX_ID)
  if (!valid) return null
  return {
    idDonHang: BigInt(parts[0]!),
    idCuaHang: BigInt(parts[1]!),
    idBienThe: BigInt(parts[2]!),
  }
}

function invalidCursor(): never {
  throw new BadRequestException({
    code: "VALIDATION_ERROR",
    message: "Cursor không hợp lệ",
  })
}

type Cursor = { at: Date; key: ReviewKey }

function parseCursor(value: string | undefined): Cursor | null {
  if (!value) return null
  const [at, reviewId] = value.split("|")
  const key = parseReviewId(reviewId ?? "")
  const time = new Date(at!)
  if (!key || Number.isNaN(time.getTime())) invalidCursor()
  return { at: time, key }
}

function notFound(): never {
  throw new NotFoundException({
    code: "NOT_FOUND",
    message: "Không tìm thấy đánh giá",
  })
}

const orderSelect = {
  maDonHangRieng: true,
  donHang: {
    select: {
      idNguoiMua: true,
      maDonHang: true,
      nguoiMua: {
        select: { anhDaiDien: true, nguoiDung: { select: { hoTen: true } } },
      },
    },
  },
} satisfies Prisma.DonHangRiengSelect

const productSelect = {
  idDonHang: true,
  idCuaHang: true,
  idBienThe: true,
  soSao: true,
  noiDung: true,
  anh: true,
  thoiGianDanhGia: true,
  phanHoiShop: true,
  thoiGianPhanHoi: true,
  chiTietDonHang: {
    select: {
      tenSanPham: true,
      tenBienThe: true,
      bienThe: { select: { idSanPham: true } },
      donHangRieng: { select: orderSelect },
    },
  },
} satisfies Prisma.DanhGiaSelect

type ProductRow = Prisma.DanhGiaGetPayload<{ select: typeof productSelect }>

// Bản ghi đánh giá kèm người mua (để thông báo) và phần trả về.
type ReviewRecord = {
  buyerId: bigint
  view: SellerReview
}

function reviewIdOf(key: ReviewKey) {
  return `product:${key.idDonHang}:${key.idCuaHang}:${key.idBienThe}`
}

function productRecord(row: ProductRow): ReviewRecord {
  const line = row.chiTietDonHang
  const order = line.donHangRieng
  return {
    buyerId: order.donHang.idNguoiMua,
    view: {
      reviewId: reviewIdOf(row),
      orderId: row.idDonHang.toString(),
      orderCode: order.maDonHangRieng ?? order.donHang.maDonHang ?? null,
      productId: line.bienThe.idSanPham.toString(),
      productName: line.tenSanPham,
      variantName: line.tenBienThe,
      rating: row.soSao,
      content: row.noiDung ?? "",
      imageUrls: row.anh,
      // Người bán thấy tên người mua trong phạm vi đơn của gian hàng; không trả liên hệ.
      buyerName: order.donHang.nguoiMua.nguoiDung.hoTen,
      buyerAvatarUrl: order.donHang.nguoiMua.anhDaiDien ?? null,
      createdAt: row.thoiGianDanhGia.toISOString(),
      reply:
        row.phanHoiShop !== null && row.thoiGianPhanHoi
          ? {
              content: row.phanHoiShop,
              repliedAt: row.thoiGianPhanHoi.toISOString(),
            }
          : null,
    },
  }
}

function counts(rows: { soSao: number; _count: { _all: number } }[]) {
  const result: RatingCounts = {}
  for (const row of rows)
    if (row.soSao >= 1 && row.soSao <= 5)
      result[row.soSao as 1 | 2 | 3 | 4 | 5] = row._count._all
  return result
}

function replied(value: boolean | undefined) {
  return value === undefined
    ? {}
    : value
      ? { phanHoiShop: { not: null } }
      : { phanHoiShop: null }
}

@Injectable()
export class SellerReviewsService {
  constructor(
    private readonly db: PrismaService,
    private readonly notifications: NotificationWriter
  ) {}

  async list(
    seller: bigint,
    store: bigint,
    query: SellerReviewQuery
  ): Promise<Page> {
    const cursor = parseCursor(query.cursor)
    const productId =
      query.productId !== undefined ? BigInt(query.productId) : undefined
    if (productId !== undefined && productId > MAX_ID)
      throw new BadRequestException({
        code: "VALIDATION_ERROR",
        message: "productId vượt miền bigint",
      })

    return this.db.$transaction(
      async (tx) => {
        await findOwnedStore(tx, store, seller)
        const where: Prisma.DanhGiaWhereInput = {
          idCuaHang: store,
          soSao: query.rating,
          ...replied(query.replied),
          ...(productId !== undefined
            ? { chiTietDonHang: { bienThe: { idSanPham: productId } } }
            : {}),
        }
        const [rows, total, unrepliedCount, groups] = await Promise.all([
          tx.danhGia.findMany({
            where: {
              ...where,
              // Mới nhất trước, cùng thời điểm theo idDonHang rồi idBienThe giảm dần.
              OR: cursor
                ? [
                    { thoiGianDanhGia: { lt: cursor.at } },
                    {
                      thoiGianDanhGia: cursor.at,
                      idDonHang: { lt: cursor.key.idDonHang },
                    },
                    {
                      thoiGianDanhGia: cursor.at,
                      idDonHang: cursor.key.idDonHang,
                      idBienThe: { lt: cursor.key.idBienThe },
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
            select: productSelect,
          }),
          tx.danhGia.count({ where }),
          tx.danhGia.count({ where: { idCuaHang: store, phanHoiShop: null } }),
          tx.danhGia.groupBy({
            by: ["soSao"],
            where: { idCuaHang: store },
            _count: { _all: true },
          }),
        ])
        const page = rows.slice(0, query.limit)
        const last = rows.length > query.limit ? page.at(-1)! : null
        return {
          items: page.map((row) => productRecord(row).view),
          nextCursor: last
            ? `${last.thoiGianDanhGia.toISOString()}|${reviewIdOf(last)}`
            : null,
          total,
          unrepliedCount,
          summary: ratingSummary(counts(groups)),
        }
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
    )
  }

  async reply(
    seller: bigint,
    store: bigint,
    reviewId: string,
    content: string
  ): Promise<SellerReview> {
    const key = parseReviewId(reviewId)
    // Đánh giá của gian hàng khác không lộ sự tồn tại: trả 404 như không tìm thấy.
    if (!key || key.idCuaHang !== store) notFound()
    const text = content.trim()
    return this.db.$transaction(async (tx) => {
      const owned = await findOwnedStore(tx, store, seller)
      const now = new Date()
      // Ghi có điều kiện "chưa phản hồi" để hai lần gửi đồng thời chỉ một lần thành công.
      const updated = await tx.danhGia.updateMany({
        where: { ...key, phanHoiShop: null },
        data: { phanHoiShop: text, thoiGianPhanHoi: now, updatedAt: now },
      })
      const record = await this.record(tx, key)
      if (!record) notFound()
      if (updated.count !== 1)
        throw new ConflictException({
          code: "ALREADY_REPLIED",
          message: "Đánh giá đã có phản hồi; phản hồi không được sửa",
        })
      await this.notifications.notify(
        {
          userId: record.buyerId,
          type: "HeThong",
          title: "Gian hàng đã phản hồi đánh giá",
          content: `${owned.tenShop} đã phản hồi đánh giá của bạn`,
          target: { kind: "review", id: record.view.reviewId },
          sentAt: now,
        },
        tx
      )
      return record.view
    })
  }

  private async record(tx: Tx, key: ReviewKey) {
    const row = await tx.danhGia.findFirst({
      where: key,
      select: productSelect,
    })
    return row ? productRecord(row) : null
  }
}
