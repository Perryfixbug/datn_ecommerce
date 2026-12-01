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
type Kind = SellerReview["kind"]
type Tx = Prisma.TransactionClient

const MAX_ID = 9223372036854775807n
const ID = /^[1-9][0-9]{0,18}$/

// ReviewId: product:<orderId>:<storeId>:<variantId> (R-25) hoặc store:<orderId>:<storeId>.
type ReviewKey = {
  kind: Kind
  idDonHang: bigint
  idCuaHang: bigint
  idBienThe: bigint | null
}

function parseReviewId(value: string): ReviewKey | null {
  const [kind, ...parts] = value.split(":")
  const valid =
    ((kind === "product" && parts.length === 3) ||
      (kind === "store" && parts.length === 2)) &&
    parts.every((part) => ID.test(part) && BigInt(part) <= MAX_ID)
  if (!valid) return null
  return {
    kind: kind as Kind,
    idDonHang: BigInt(parts[0]!),
    idCuaHang: BigInt(parts[1]!),
    idBienThe: kind === "product" ? BigInt(parts[2]!) : null,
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

const reviewFields = {
  idDonHang: true,
  idCuaHang: true,
  soSao: true,
  noiDung: true,
  anh: true,
  thoiGianDanhGia: true,
  phanHoiShop: true,
  thoiGianPhanHoi: true,
} as const

const productSelect = {
  ...reviewFields,
  idBienThe: true,
  chiTietDonHang: {
    select: {
      tenSanPham: true,
      tenBienThe: true,
      bienThe: { select: { idSanPham: true } },
      donHangRieng: { select: orderSelect },
    },
  },
} satisfies Prisma.DanhGiaSelect
const storeSelect = {
  ...reviewFields,
  donHangRieng: { select: orderSelect },
} satisfies Prisma.DanhGiaCuaHangSelect

type ProductRow = Prisma.DanhGiaGetPayload<{ select: typeof productSelect }>
type StoreRow = Prisma.DanhGiaCuaHangGetPayload<{ select: typeof storeSelect }>
type Order = Prisma.DonHangRiengGetPayload<{ select: typeof orderSelect }>

// Bản ghi chuẩn hóa từ hai bảng, giữ khóa sắp xếp, người mua và phần trả về.
type ReviewRecord = {
  at: Date
  key: ReviewKey
  buyerId: bigint
  view: SellerReview
}

function reviewIdOf(key: ReviewKey) {
  return key.kind === "product"
    ? `product:${key.idDonHang}:${key.idCuaHang}:${key.idBienThe}`
    : `store:${key.idDonHang}:${key.idCuaHang}`
}

function base(
  key: ReviewKey,
  order: Order,
  row: Pick<
    ProductRow,
    | "soSao"
    | "noiDung"
    | "anh"
    | "thoiGianDanhGia"
    | "phanHoiShop"
    | "thoiGianPhanHoi"
  >
) {
  return {
    reviewId: reviewIdOf(key),
    kind: key.kind,
    orderId: key.idDonHang.toString(),
    orderCode: order.maDonHangRieng ?? order.donHang.maDonHang ?? null,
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
  }
}

function productRecord(row: ProductRow): ReviewRecord {
  const key: ReviewKey = {
    kind: "product",
    idDonHang: row.idDonHang,
    idCuaHang: row.idCuaHang,
    idBienThe: row.idBienThe,
  }
  const line = row.chiTietDonHang
  return {
    at: row.thoiGianDanhGia,
    key,
    buyerId: line.donHangRieng.donHang.idNguoiMua,
    view: {
      ...base(key, line.donHangRieng, row),
      productId: line.bienThe.idSanPham.toString(),
      productName: line.tenSanPham,
      variantName: line.tenBienThe,
    },
  }
}

function storeRecord(row: StoreRow): ReviewRecord {
  const key: ReviewKey = {
    kind: "store",
    idDonHang: row.idDonHang,
    idCuaHang: row.idCuaHang,
    idBienThe: null,
  }
  return {
    at: row.thoiGianDanhGia,
    key,
    buyerId: row.donHangRieng.donHang.idNguoiMua,
    view: {
      ...base(key, row.donHangRieng, row),
      productId: null,
      productName: null,
      variantName: null,
    },
  }
}

// Giảm dần theo thời điểm, rồi ReviewId: loại theo chuỗi ("store" > "product"), ID theo số.
function compareDesc(a: ReviewRecord, b: ReviewRecord) {
  const time = b.at.getTime() - a.at.getTime()
  if (time) return time
  if (a.key.kind !== b.key.kind) return a.key.kind < b.key.kind ? 1 : -1
  for (const field of ["idDonHang", "idCuaHang", "idBienThe"] as const) {
    const diff = (b.key[field] ?? 0n) - (a.key[field] ?? 0n)
    if (diff) return diff > 0n ? 1 : -1
  }
  return 0
}

type TimeFilter = { lt: Date } | { lte: Date } | Date

// Điều kiện "sau cursor" theo từng loại, ứng với compareDesc.
function afterCursor<W>(
  cursor: Cursor | null,
  kind: Kind,
  time: (filter: TimeFilter) => W,
  sameTime: (key: ReviewKey) => W[]
): W[] | undefined {
  if (!cursor) return undefined
  if (kind > cursor.key.kind) return [time({ lt: cursor.at })]
  if (kind < cursor.key.kind) return [time({ lte: cursor.at })]
  return [time({ lt: cursor.at }), ...sameTime(cursor.key)]
}

function addCounts(
  target: RatingCounts,
  rows: { soSao: number; _count: { _all: number } }[]
) {
  for (const row of rows)
    if (row.soSao >= 1 && row.soSao <= 5) {
      const star = row.soSao as 1 | 2 | 3 | 4 | 5
      target[star] = (target[star] ?? 0) + row._count._all
    }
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
    // productId chỉ áp cho đánh giá sản phẩm nên loại đánh giá cửa hàng khỏi kết quả.
    const wantsProduct = query.kind !== "store"
    const wantsStore = query.kind !== "product" && productId === undefined
    const take = query.limit + 1

    return this.db.$transaction(
      async (tx) => {
        await findOwnedStore(tx, store, seller)
        const productWhere: Prisma.DanhGiaWhereInput = {
          idCuaHang: store,
          soSao: query.rating,
          ...replied(query.replied),
          ...(productId !== undefined
            ? { chiTietDonHang: { bienThe: { idSanPham: productId } } }
            : {}),
        }
        const storeWhere: Prisma.DanhGiaCuaHangWhereInput = {
          idCuaHang: store,
          soSao: query.rating,
          ...replied(query.replied),
        }
        const [
          products,
          stores,
          productTotal,
          storeTotal,
          productUnreplied,
          storeUnreplied,
          productGroups,
          storeGroups,
        ] = await Promise.all([
          wantsProduct
            ? tx.danhGia.findMany({
                where: {
                  ...productWhere,
                  OR: afterCursor<Prisma.DanhGiaWhereInput>(
                    cursor,
                    "product",
                    (thoiGianDanhGia) => ({ thoiGianDanhGia }),
                    (key) => [
                      {
                        thoiGianDanhGia: cursor!.at,
                        idDonHang: { lt: key.idDonHang },
                      },
                      {
                        thoiGianDanhGia: cursor!.at,
                        idDonHang: key.idDonHang,
                        idBienThe: { lt: key.idBienThe! },
                      },
                    ]
                  ),
                },
                orderBy: [
                  { thoiGianDanhGia: "desc" },
                  { idDonHang: "desc" },
                  { idBienThe: "desc" },
                ],
                take,
                select: productSelect,
              })
            : [],
          wantsStore
            ? tx.danhGiaCuaHang.findMany({
                where: {
                  ...storeWhere,
                  OR: afterCursor<Prisma.DanhGiaCuaHangWhereInput>(
                    cursor,
                    "store",
                    (thoiGianDanhGia) => ({ thoiGianDanhGia }),
                    (key) => [
                      {
                        thoiGianDanhGia: cursor!.at,
                        idDonHang: { lt: key.idDonHang },
                      },
                    ]
                  ),
                },
                orderBy: [{ thoiGianDanhGia: "desc" }, { idDonHang: "desc" }],
                take,
                select: storeSelect,
              })
            : [],
          wantsProduct ? tx.danhGia.count({ where: productWhere }) : 0,
          wantsStore ? tx.danhGiaCuaHang.count({ where: storeWhere }) : 0,
          tx.danhGia.count({ where: { idCuaHang: store, phanHoiShop: null } }),
          tx.danhGiaCuaHang.count({
            where: { idCuaHang: store, phanHoiShop: null },
          }),
          tx.danhGia.groupBy({
            by: ["soSao"],
            where: { idCuaHang: store },
            _count: { _all: true },
          }),
          tx.danhGiaCuaHang.groupBy({
            by: ["soSao"],
            where: { idCuaHang: store },
            _count: { _all: true },
          }),
        ])
        const records = [
          ...products.map(productRecord),
          ...stores.map(storeRecord),
        ].sort(compareDesc)
        const page = records.slice(0, query.limit)
        const last = records.length > query.limit ? page.at(-1)! : null
        const counts: RatingCounts = {}
        addCounts(counts, productGroups)
        addCounts(counts, storeGroups)
        return {
          items: page.map((record) => record.view),
          nextCursor: last
            ? `${last.at.toISOString()}|${last.view.reviewId}`
            : null,
          total: productTotal + storeTotal,
          unrepliedCount: productUnreplied + storeUnreplied,
          summary: ratingSummary(counts),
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
      const data = { phanHoiShop: text, thoiGianPhanHoi: now, updatedAt: now }
      const updated =
        key.kind === "product"
          ? await tx.danhGia.updateMany({
              where: {
                idDonHang: key.idDonHang,
                idCuaHang: key.idCuaHang,
                idBienThe: key.idBienThe!,
                phanHoiShop: null,
              },
              data,
            })
          : await tx.danhGiaCuaHang.updateMany({
              where: {
                idDonHang: key.idDonHang,
                idCuaHang: key.idCuaHang,
                phanHoiShop: null,
              },
              data,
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
    if (key.kind === "product") {
      const row = await tx.danhGia.findFirst({
        where: {
          idDonHang: key.idDonHang,
          idCuaHang: key.idCuaHang,
          idBienThe: key.idBienThe!,
        },
        select: productSelect,
      })
      return row ? productRecord(row) : null
    }
    const row = await tx.danhGiaCuaHang.findFirst({
      where: { idDonHang: key.idDonHang, idCuaHang: key.idCuaHang },
      select: storeSelect,
    })
    return row ? storeRecord(row) : null
  }
}
