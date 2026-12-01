import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import type { z } from "zod"
import type {
  BuyerOrdersListBuyerOrdersQueryParams,
  BuyerOrdersMarkBuyerReturnShippedBody,
  BuyerOrdersRequestBuyerReturnBody,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { Prisma } from "../../../generated/prisma/client.js"
import { normalizeCode } from "../../common/public-code.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import {
  OrderLifecycleService,
  orderClock,
  type StoreOrderKey,
} from "./order-lifecycle.service.js"
import {
  SELLER_RESPONSE_MS,
  addMs,
  buyerCanCancel,
} from "./order-transitions.js"
import {
  decodeCursor,
  displayCode,
  encodeCursor,
  nextId,
  toSecond,
  vietnamDayStart,
} from "./order-values.js"
import {
  buyerOrderInclude,
  toBuyerOrderDetail,
  toBuyerOrderSummary,
  toReturnDetail,
} from "./shop-orders.mapper.js"
import { evidenceMoves } from "../../common/media-path.js"
import { MediaService } from "../media/media.service.js"

type Tx = Prisma.TransactionClient
export type BuyerOrderQuery = z.infer<
  typeof BuyerOrdersListBuyerOrdersQueryParams
>
type ReturnInput = z.infer<typeof BuyerOrdersRequestBuyerReturnBody>
type ShipmentInput = z.infer<typeof BuyerOrdersMarkBuyerReturnShippedBody>

const DAY_MS = 86_400_000

function notFound(): never {
  throw new NotFoundException({
    code: "NOT_FOUND",
    message: "Không tìm thấy đơn hàng",
  })
}

function conflict(code: string, message: string): never {
  throw new ConflictException({ code, message })
}

function invalid(message: string): never {
  throw new BadRequestException({ code: "VALIDATION_ERROR", message })
}

@Injectable()
export class ShopOrdersService {
  constructor(
    private readonly db: PrismaService,
    private readonly lifecycle: OrderLifecycleService,
    private readonly media: MediaService
  ) {}

  private load(tx: Tx | PrismaService, buyerId: bigint, key: StoreOrderKey) {
    return tx.donHangRieng.findFirst({
      where: { ...key, donHang: { idNguoiMua: buyerId } },
      include: buyerOrderInclude,
    })
  }

  private async owned(tx: Tx, buyerId: bigint, key: StoreOrderKey) {
    const row = await tx.donHangRieng.findFirst({
      where: { ...key, donHang: { idNguoiMua: buyerId } },
      select: { idDonHang: true },
    })
    if (!row) notFound()
  }

  /** Áp mốc đến hạn rồi đọc lại đơn shop trong cùng transaction. */
  private async settled(
    tx: Tx,
    buyerId: bigint,
    key: StoreOrderKey,
    now: Date
  ) {
    await this.owned(tx, buyerId, key)
    await this.lifecycle.settle(tx, key, now)
    return (await this.load(tx, buyerId, key)) ?? notFound()
  }

  private write<T>(work: (tx: Tx) => Promise<T>) {
    return this.db
      .$transaction(work, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      })
      .catch((error: unknown) => {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          ["P2002", "P2034"].includes(error.code)
        )
          conflict(
            "ORDER_STATUS_CONFLICT",
            "Đơn hàng vừa thay đổi, vui lòng tải lại"
          )
        throw error
      })
  }

  async list(buyerId: bigint, query: BuyerOrderQuery, now = new Date()) {
    const from = query.from ? vietnamDayStart(query.from) : undefined
    const to = query.to ? vietnamDayStart(query.to) : undefined
    if (from === null || to === null) invalid("Ngày không hợp lệ")
    if (from && to && from > to) invalid("from phải trước hoặc bằng to")
    const cursor = query.cursor ? decodeCursor(query.cursor, 3) : undefined
    if (cursor === null) invalid("cursor không hợp lệ")

    await this.lifecycle.settleBuyer(buyerId, now)

    const placed: Prisma.DateTimeFilter = {}
    if (from) placed.gte = from
    if (to) placed.lt = addMs(to, DAY_MS)
    const where: Prisma.DonHangRiengWhereInput = {
      donHang: { idNguoiMua: buyerId, thoiGianDat: placed },
      ...(query.status ? { trangThaiDon: query.status } : {}),
    }
    let page = where
    if (cursor) {
      const [time, order, store] = cursor.map((part) => BigInt(part)) as [
        bigint,
        bigint,
        bigint,
      ]
      const at = new Date(Number(time))
      page = {
        AND: [
          where,
          {
            OR: [
              { donHang: { thoiGianDat: { lt: at } } },
              { donHang: { thoiGianDat: at }, idDonHang: { lt: order } },
              {
                donHang: { thoiGianDat: at },
                idDonHang: order,
                idCuaHang: { lt: store },
              },
            ],
          },
        ],
      }
    }
    const limit = query.limit
    const [rows, total] = await Promise.all([
      this.db.donHangRieng.findMany({
        where: page,
        include: buyerOrderInclude,
        orderBy: [
          { donHang: { thoiGianDat: "desc" } },
          { idDonHang: "desc" },
          { idCuaHang: "desc" },
        ],
        take: limit + 1,
      }),
      this.db.donHangRieng.count({ where }),
    ])
    const items = rows.slice(0, limit)
    const last = items[items.length - 1]
    return {
      nextCursor:
        rows.length > limit && last
          ? encodeCursor([
              last.donHang.thoiGianDat.getTime(),
              last.idDonHang,
              last.idCuaHang,
            ])
          : null,
      total,
      items: items.map(toBuyerOrderSummary),
    }
  }

  async detail(buyerId: bigint, key: StoreOrderKey, now = new Date()) {
    const row = await this.db.$transaction((tx) =>
      this.settled(tx, buyerId, key, now)
    )
    return toBuyerOrderDetail(row, now)
  }

  /** Chi tiết theo mã đơn shop trên URL; mã không tồn tại hoặc đơn của người khác đều trả 404. */
  async detailByCode(
    buyerId: bigint,
    storeOrderCode: string,
    now = new Date()
  ) {
    const row = await this.db.donHangRieng.findFirst({
      where: {
        maDonHangRieng: normalizeCode(storeOrderCode),
        donHang: { idNguoiMua: buyerId },
      },
      select: { idDonHang: true, idCuaHang: true },
    })
    if (!row) notFound()
    return this.detail(
      buyerId,
      { idDonHang: row.idDonHang, idCuaHang: row.idCuaHang },
      now
    )
  }

  async cancel(
    buyerId: bigint,
    key: StoreOrderKey,
    reason: string,
    now = new Date()
  ) {
    const row = await this.write(async (tx) => {
      const current = await this.settled(tx, buyerId, key, now)
      if (current.trangThaiDon === "DaHuy" && current.nguoiHuy === "NguoiMua")
        return current
      if (!buyerCanCancel(orderClock(current).order))
        conflict(
          "ORDER_STATUS_CONFLICT",
          "Chỉ hủy được đơn shop đang chờ xác nhận"
        )
      const done = await this.lifecycle.cancelStoreOrder(tx, key, {
        actor: "NguoiMua",
        reason: reason.trim(),
        at: now,
        from: ["ChoXacNhan"],
      })
      if (!done)
        conflict("ORDER_STATUS_CONFLICT", "Đơn hàng vừa thay đổi trạng thái")
      await this.lifecycle.notifySeller(
        tx,
        key,
        "Người mua đã hủy đơn",
        `Đơn ${current.maDonHangRieng ?? key.idDonHang} bị người mua hủy: ${reason.trim()}`,
        now
      )
      return (await this.load(tx, buyerId, key)) ?? notFound()
    })
    return toBuyerOrderDetail(row, now)
  }

  async confirmReceipt(buyerId: bigint, key: StoreOrderKey, now = new Date()) {
    const row = await this.write(async (tx) => {
      const current = await this.settled(tx, buyerId, key, now)
      if (current.trangThaiDon === "DaNhan") return current
      if (current.trangThaiDon !== "DaGiao")
        conflict(
          "ORDER_STATUS_CONFLICT",
          "Chỉ xác nhận đã nhận khi đơn ở trạng thái Đã giao"
        )
      const done = await this.lifecycle.receive(tx, key, "NguoiMua", now, [
        "DaGiao",
      ])
      if (!done)
        conflict("ORDER_STATUS_CONFLICT", "Đơn hàng vừa thay đổi trạng thái")
      return (await this.load(tx, buyerId, key)) ?? notFound()
    })
    return toBuyerOrderDetail(row, now)
  }

  async requestReturn(
    buyerId: bigint,
    key: StoreOrderKey,
    raw: ReturnInput,
    now = new Date()
  ) {
    // Mã phiếu hoàn sinh trước để chuyển bằng chứng tạm trước giao dịch.
    const code = displayCode("HH", now)
    return this.media.commit(
      buyerId,
      evidenceMoves(code, raw.evidenceUrls),
      (resolve) =>
        this.createReturn(
          buyerId,
          key,
          { ...raw, evidenceUrls: raw.evidenceUrls.map((url) => resolve(url)) },
          code,
          now
        )
    )
  }

  private async createReturn(
    buyerId: bigint,
    key: StoreOrderKey,
    input: ReturnInput,
    code: string,
    now: Date
  ) {
    const row = await this.write(async (tx) => {
      await this.owned(tx, buyerId, key)
      const current = (await this.load(tx, buyerId, key)) ?? notFound()
      if (current.hoanHang)
        conflict("RETURN_ALREADY_EXISTS", "Đơn shop đã có yêu cầu hoàn hàng")
      const timers = await this.lifecycle.pendingTimers(tx, key, now)
      if (current.trangThaiDon === "DaGiao" && timers.length)
        conflict("RETURN_WINDOW_EXPIRED", "Đã quá hạn yêu cầu hoàn hàng")
      await this.lifecycle.applyTimers(tx, key, timers)
      if (current.trangThaiDon !== "DaGiao")
        conflict(
          "ORDER_STATUS_CONFLICT",
          "Chỉ yêu cầu hoàn hàng khi đơn ở trạng thái Đã giao"
        )
      const moved = await tx.donHangRieng.updateMany({
        where: { ...key, trangThaiDon: "DaGiao" },
        data: {
          trangThaiDon: "DangHoanHang",
          version: { increment: 1 },
          updatedAt: toSecond(now),
        },
      })
      if (moved.count !== 1)
        conflict("ORDER_STATUS_CONFLICT", "Đơn hàng vừa thay đổi trạng thái")
      await tx.hoanHang.create({
        data: {
          ...key,
          maHoanHang: code,
          lyDoHoan: input.reason.trim(),
          moTa: input.description.trim(),
          trangThai: "ChoNguoiBan",
          thoiGianGui: toSecond(now),
          hanPhanHoi: toSecond(addMs(now, SELLER_RESPONSE_MS)),
          benChiuPhiGuiTra: input.returnShippingFeeBearer,
          updatedAt: toSecond(now),
        },
      })
      await tx.bangChungHoSo.create({
        data: {
          idBangChung: nextId(),
          ...key,
          idNguoiGui: buyerId,
          benGui: "NguoiMua",
          nguon: "TaoHoSo",
          urls: input.evidenceUrls,
          thoiGianGui: now,
        },
      })
      await this.lifecycle.addEvent(tx, key, "YeuCauHoan", "NguoiMua", now, {
        description: input.reason.trim(),
      })
      await this.lifecycle.notifySeller(
        tx,
        key,
        "Yêu cầu hoàn hàng mới",
        `Người mua yêu cầu hoàn đơn ${current.maDonHangRieng ?? key.idDonHang}: ${input.reason.trim()}`,
        now
      )
      return (await this.load(tx, buyerId, key)) ?? notFound()
    })
    return toReturnDetail(row) ?? notFound()
  }

  async getReturn(buyerId: bigint, key: StoreOrderKey, now = new Date()) {
    const row = await this.db.$transaction((tx) =>
      this.settled(tx, buyerId, key, now)
    )
    const detail = toReturnDetail(row)
    if (!detail)
      throw new NotFoundException({
        code: "NOT_FOUND",
        message: "Đơn shop chưa có yêu cầu hoàn hàng",
      })
    return detail
  }

  async markReturnShipped(
    buyerId: bigint,
    key: StoreOrderKey,
    input: ShipmentInput,
    now = new Date()
  ) {
    const row = await this.write(async (tx) => {
      await this.owned(tx, buyerId, key)
      const timers = await this.lifecycle.pendingTimers(tx, key, now)
      if (timers.some((timer) => timer.kind === "returnShipExpired"))
        conflict(
          "RETURN_SHIPMENT_EXPIRED",
          "Đã quá hạn gửi hàng trả, yêu cầu hoàn hàng bị hủy"
        )
      await this.lifecycle.applyTimers(tx, key, timers)
      const current = (await this.load(tx, buyerId, key)) ?? notFound()
      const ret = current.hoanHang
      if (!ret)
        throw new NotFoundException({
          code: "NOT_FOUND",
          message: "Đơn shop chưa có yêu cầu hoàn hàng",
        })
      if (ret.trangThai === "DangGuiTra") {
        if (input.trackingCode && !ret.maVanDonTra)
          await tx.hoanHang.updateMany({
            where: { ...key, trangThai: "DangGuiTra", maVanDonTra: null },
            data: { maVanDonTra: input.trackingCode, updatedAt: toSecond(now) },
          })
        return (await this.load(tx, buyerId, key)) ?? notFound()
      }
      if (ret.trangThai !== "ChoGuiTra")
        conflict(
          "RETURN_STATUS_CONFLICT",
          "Phiếu hoàn hàng không ở trạng thái chờ gửi hàng trả"
        )
      const updated = await tx.hoanHang.updateMany({
        where: { ...key, trangThai: "ChoGuiTra" },
        data: {
          trangThai: "DangGuiTra",
          thoiGianGuiTra: now,
          maVanDonTra: input.trackingCode ?? null,
          updatedAt: toSecond(now),
        },
      })
      if (updated.count !== 1)
        conflict("RETURN_STATUS_CONFLICT", "Phiếu hoàn hàng vừa thay đổi")
      await this.lifecycle.addEvent(tx, key, "GuiHangTra", "NguoiMua", now, {
        description: input.trackingCode
          ? `Mã vận đơn: ${input.trackingCode}`
          : null,
      })
      await this.lifecycle.notifySeller(
        tx,
        key,
        "Người mua đã gửi hàng trả",
        `Đơn ${current.maDonHangRieng ?? key.idDonHang} đã được gửi trả`,
        now
      )
      return (await this.load(tx, buyerId, key)) ?? notFound()
    })
    return toReturnDetail(row) ?? notFound()
  }
}
