import { randomBytes } from "node:crypto"
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common"
import type { z } from "zod"
import type { PublicLivestreamsGetLivestreamResponse } from "../../../../../packages/api-contract/src/generated/shop.js"
import type { Prisma } from "../../../generated/prisma/client.js"

// Giá trị và cách trình bày dùng chung cho livestream phía người bán và người xem.

export type LiveProduct = z.infer<
  typeof PublicLivestreamsGetLivestreamResponse
>["products"][number]
type Db = Pick<Prisma.TransactionClient, "sanPham" | "bienThe" | "nguoiDung">

/** Phiên đang phát mà máy chủ media mất tín hiệu quá 2 phút thì tự kết thúc. */
export const OFFLINE_GRACE_MS = 2 * 60_000
/** Khoảng tối thiểu giữa hai lần hỏi máy chủ media cho cùng một phiên. */
export const STATUS_TTL_MS = 10_000
/** Luồng vào tối đa 720p; máy chủ media chuyển mã thêm 480p cho người xem. */
export const MAX_VIDEO_HEIGHT = 720
export const INGEST_PROFILE = {
  width: 1280,
  height: 720,
  maxFramerate: 30,
  maxBitrateKbps: 3500,
}
/** Mỗi người mua tối đa một bình luận trong khoảng này (giây). */
export const COMMENT_INTERVAL_SECONDS = 2

export const sessionSelect = {
  idPhien: true,
  idCuaHang: true,
  tieuDe: true,
  anhBia: true,
  nguonPhat: true,
  trangThai: true,
  idSanPhamGhim: true,
  luotXemHienTai: true,
  luotXemCaoNhat: true,
  soBinhLuan: true,
  batDauLuc: true,
  ketThucLuc: true,
  matTinHieuLuc: true,
  createdAt: true,
} satisfies Prisma.PhienLiveSelect
export type SessionRow = Prisma.PhienLiveGetPayload<{
  select: typeof sessionSelect
}>

export function invalid(message: string): never {
  throw new BadRequestException({ code: "VALIDATION_ERROR", message })
}

export function conflict(code: string, message: string): never {
  throw new ConflictException({ code, message })
}

export function notFound(): never {
  throw new NotFoundException({
    code: "NOT_FOUND",
    message: "Không tìm thấy phiên livestream",
  })
}

export function ended(): never {
  conflict("LIVESTREAM_ENDED", "Phiên livestream đã kết thúc")
}

/** Stream key ngẫu nhiên của phiên (32 ký tự base64url). */
export function newStreamKey() {
  return randomBytes(24).toString("base64url")
}

function imageOf(product: { anh: string | null; details: unknown }) {
  const details = (product.details ?? {}) as { imageUrls?: unknown }
  const first = Array.isArray(details.imageUrls)
    ? details.imageUrls.find((url) => typeof url === "string")
    : undefined
  return (first as string | undefined) ?? product.anh ?? null
}

/** Sản phẩm còn công khai với người xem (cùng điều kiện danh mục công khai). */
export function visibleProduct(row: {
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
 * Sản phẩm gắn kèm (phiên live hoặc video ngắn) theo thứ tự đã sắp, nhóm theo
 * `ownerOf(link)`, kèm giá thấp nhất của biến thể còn bán. `visible` lọc sản phẩm còn
 * công khai (phía người xem).
 */
export async function liveProducts<
  L extends { idSanPham: bigint; thuTu: number },
>(
  db: Db,
  links: L[],
  ownerOf: (link: L) => bigint,
  visible: (row: {
    trangThai: string
    deletedAt: Date | null
    moderationStatus: string
  }) => boolean = () => true
) {
  const ids = [...new Set(links.map((link) => link.idSanPham))]
  const [products, variants] = ids.length
    ? await Promise.all([
        db.sanPham.findMany({
          where: { idSanPham: { in: ids } },
          select: {
            idSanPham: true,
            maSanPham: true,
            tenSanPham: true,
            anh: true,
            details: true,
            trangThai: true,
            deletedAt: true,
            moderationStatus: true,
          },
        }),
        db.bienThe.findMany({
          where: { idSanPham: { in: ids }, deletedAt: null },
          select: { idSanPham: true, gia: true },
        }),
      ])
    : [[], []]
  const minPrice = new Map<bigint, bigint>()
  for (const variant of variants) {
    const price = BigInt(variant.gia.toString())
    const current = minPrice.get(variant.idSanPham)
    if (current === undefined || price < current)
      minPrice.set(variant.idSanPham, price)
  }
  const byId = new Map(products.map((row) => [row.idSanPham, row]))
  const result = new Map<bigint, LiveProduct[]>()
  for (const link of [...links].sort((a, b) => a.thuTu - b.thuTu)) {
    const product = byId.get(link.idSanPham)
    if (!product || !visible(product)) continue
    const owner = ownerOf(link)
    const list = result.get(owner) ?? []
    list.push({
      productId: product.idSanPham.toString(),
      productCode: product.maSanPham,
      name: product.tenSanPham,
      imageUrl: imageOf(product),
      minPrice: minPrice.get(product.idSanPham)?.toString() ?? null,
      status: product.trangThai as LiveProduct["status"],
    })
    result.set(owner, list)
  }
  return result
}

/**
 * Tên rút gọn hiển thị trong bình luận live: tên gọi rồi chữ đầu của họ và tên đệm,
 * viết hoa và bỏ dấu (giữ "Đ"), ví dụ "Ngô Thành Trung" → "TrungNT". Đủ để người bán
 * gọi tên người hỏi mà không công khai họ tên đầy đủ.
 */
export function shortName(fullName: string): string {
  const words = fullName.trim().split(/\s+/u).filter(Boolean)
  const given = words.pop()
  if (!given) return "***"
  // NFD tách dấu khỏi chữ cái nên ký tự đầu là chữ không dấu; "Đ" không tách nên giữ.
  const initials = words
    .map((word) => word.normalize("NFD").charAt(0).toLocaleUpperCase("vi"))
    .join("")
  const name = given.charAt(0).toLocaleUpperCase("vi") + given.slice(1)
  return name + initials
}

/** Tên rút gọn của người bình luận (shortName). */
export async function authorNames(db: Db, userIds: bigint[]) {
  const ids = [...new Set(userIds)]
  const users = ids.length
    ? await db.nguoiDung.findMany({
        where: { idNguoiDung: { in: ids } },
        select: { idNguoiDung: true, hoTen: true },
      })
    : []
  return new Map(users.map((row) => [row.idNguoiDung, shortName(row.hoTen)]))
}
