import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import type { z } from "zod"
import type {
  StoreVouchersCreateBody,
  StoreVouchersGetVoucherResponse,
  StoreVouchersListQueryParams,
  StoreVouchersListResponse,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { Prisma } from "../../../generated/prisma/client.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import {
  canSell,
  findOwnedStore,
} from "../seller-account/seller-store-access.js"
import {
  decodeCursor,
  encodeCursor,
  nextId,
  toSecond,
  vnd,
} from "../shop-orders/order-values.js"
import { voucherInputProblem, voucherStatus } from "./voucher-status.js"

export type VoucherInput = z.infer<typeof StoreVouchersCreateBody>
export type VoucherListQuery = z.infer<typeof StoreVouchersListQueryParams>
type Voucher = z.infer<typeof StoreVouchersGetVoucherResponse>
type VoucherList = z.infer<typeof StoreVouchersListResponse>

const DEFAULT_LIMIT = 20

const voucherSelect = {
  idVoucher: true,
  idCuaHang: true,
  code: true,
  tenVoucher: true,
  loaiGiam: true,
  giaTri: true,
  giamToiDa: true,
  donToiThieu: true,
  soLuong: true,
  batDau: true,
  ketThuc: true,
  trangThai: true,
  thoiGianKetThucSom: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.VoucherSelect

type VoucherRow = Prisma.VoucherGetPayload<{ select: typeof voucherSelect }>

function invalid(message: string): never {
  throw new BadRequestException({ code: "VALIDATION_ERROR", message })
}

function notFound(): never {
  throw new NotFoundException({
    code: "NOT_FOUND",
    message: "Không tìm thấy voucher của gian hàng",
  })
}

function codeTaken(): never {
  throw new ConflictException({
    code: "VOUCHER_CODE_TAKEN",
    message: "Mã voucher đã tồn tại trong gian hàng",
  })
}

function toVoucher(row: VoucherRow, usedCount: number, now: Date): Voucher {
  return {
    voucherId: row.idVoucher.toString(),
    storeId: row.idCuaHang.toString(),
    name: row.tenVoucher,
    code: row.code ?? "",
    discountType: row.loaiGiam as Voucher["discountType"],
    discountValue: vnd(row.giaTri).toString(),
    maxDiscount: row.giamToiDa === null ? null : vnd(row.giamToiDa).toString(),
    minOrderValue: vnd(row.donToiThieu).toString(),
    usageLimit: row.soLuong,
    usedCount,
    startsAt: row.batDau.toISOString(),
    endsAt: row.ketThuc.toISOString(),
    status: voucherStatus(row, usedCount, now),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/**
 * Voucher shop theo gian hàng (S-052, S-054, R-16, R-21). Lượt dùng là số dòng
 * LuotDungVoucher, cùng nguồn checkout đọc khi kiểm tra tổng lượt và lượt mỗi người.
 */
@Injectable()
export class SellerVouchersService {
  constructor(private readonly db: PrismaService) {}

  async list(
    store: bigint,
    seller: bigint,
    query: VoucherListQuery,
    now = new Date()
  ): Promise<VoucherList> {
    await findOwnedStore(this.db, store, seller)
    const cursor = query.cursor ? decodeCursor(query.cursor, 2) : undefined
    if (cursor === null) invalid("cursor không hợp lệ")
    const limit = query.limit ?? DEFAULT_LIMIT
    const [rows, uses] = await Promise.all([
      this.db.voucher.findMany({
        where: { idCuaHang: store },
        select: voucherSelect,
        orderBy: [{ createdAt: "desc" }, { idVoucher: "desc" }],
      }),
      this.db.luotDungVoucher.findMany({
        where: { idCuaHang: store },
        select: { idVoucher: true },
      }),
    ])
    const used = new Map<bigint, number>()
    for (const use of uses)
      used.set(use.idVoucher, (used.get(use.idVoucher) ?? 0) + 1)
    // Trạng thái phụ thuộc lượt dùng và thời điểm đọc nên lọc sau khi tính; số voucher
    // mỗi gian hàng nhỏ nên lọc và phân trang trong bộ nhớ.
    const search = query.search?.trim().toLowerCase()
    const items = rows
      .map((row) => toVoucher(row, used.get(row.idVoucher) ?? 0, now))
      .filter(
        (item) =>
          (!query.status || item.status === query.status) &&
          (!search ||
            item.name.toLowerCase().includes(search) ||
            item.code.toLowerCase().includes(search))
      )
    const start = cursor
      ? items.findIndex((item) => {
          const at = Date.parse(item.createdAt)
          const id = BigInt(item.voucherId)
          const cursorAt = Number(cursor[0])
          return at < cursorAt || (at === cursorAt && id < BigInt(cursor[1]!))
        })
      : 0
    const page = start < 0 ? [] : items.slice(start, start + limit)
    const last = page[page.length - 1]
    const hasMore = start >= 0 && items.length > start + limit
    return {
      nextCursor:
        hasMore && last
          ? encodeCursor([Date.parse(last.createdAt), last.voucherId])
          : null,
      total: items.length,
      items: page,
    }
  }

  async get(store: bigint, seller: bigint, id: bigint, now = new Date()) {
    await findOwnedStore(this.db, store, seller)
    return this.read(this.db, store, id, now)
  }

  async create(
    store: bigint,
    seller: bigint,
    input: VoucherInput,
    now = new Date()
  ) {
    const problem = voucherInputProblem(input)
    if (problem) invalid(problem)
    try {
      return await this.db.$transaction(
        async (tx) => {
          const shop = await findOwnedStore(tx, store, seller)
          if (!canSell(shop))
            throw new ForbiddenException({
              code: "STORE_NOT_SELLING",
              message: "Gian hàng chưa được duyệt hoặc không hoạt động",
            })
          const clash = await tx.voucher.findFirst({
            where: { idCuaHang: store, code: input.code },
            select: { idVoucher: true },
          })
          if (clash) codeTaken()
          const time = toSecond(now)
          const row = await tx.voucher.create({
            data: {
              idVoucher: nextId(),
              idCuaHang: store,
              code: input.code,
              tenVoucher: input.name.trim(),
              loaiGiam: input.discountType,
              giaTri: input.discountValue,
              giamToiDa:
                input.discountType === "PhanTram" ? input.maxDiscount! : null,
              donToiThieu: input.minOrderValue ?? "0",
              soLuong: input.usageLimit,
              batDau: toSecond(new Date(input.startsAt)),
              ketThuc: toSecond(new Date(input.endsAt)),
              trangThai: "DangChay",
              thoiGianKetThucSom: null,
              createdAt: time,
              updatedAt: time,
            },
            select: voucherSelect,
          })
          return toVoucher(row, 0, now)
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      )
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        codeTaken()
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2034"
      )
        throw new ConflictException({
          code: "CONFLICT",
          message: "Dữ liệu vừa thay đổi. Vui lòng thử lại.",
        })
      throw error
    }
  }

  /** S-054: kết thúc sớm; gọi lại trên voucher đã kết thúc trả trạng thái hiện tại. */
  async end(store: bigint, seller: bigint, id: bigint, now = new Date()) {
    await findOwnedStore(this.db, store, seller)
    const current = await this.read(this.db, store, id, now)
    if (current.status === "DaKetThuc") return current
    await this.db.voucher.updateMany({
      where: { idVoucher: id, idCuaHang: store, thoiGianKetThucSom: null },
      data: { thoiGianKetThucSom: now, updatedAt: toSecond(now) },
    })
    return this.read(this.db, store, id, now)
  }

  private async read(
    db: Pick<PrismaService, "voucher" | "luotDungVoucher">,
    store: bigint,
    id: bigint,
    now: Date
  ) {
    const row = await db.voucher.findFirst({
      where: { idVoucher: id, idCuaHang: store },
      select: voucherSelect,
    })
    if (!row) notFound()
    const used = await db.luotDungVoucher.count({ where: { idVoucher: id } })
    return toVoucher(row, used, now)
  }
}
