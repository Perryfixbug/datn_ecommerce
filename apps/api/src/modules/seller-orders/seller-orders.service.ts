import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import type { z } from "zod"
import type {
  SellerOrdersListSellerOrdersQueryParams,
  SellerOrdersRefuseSellerReturnBody,
  SellerOrdersUpdateSellerShipmentStatusBody,
  SellerReturnsListSellerReturnsQueryParams,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { Prisma } from "../../../generated/prisma/client.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { evidenceMoves } from "../../common/media-path.js"
import { MediaService } from "../media/media.service.js"
import {
  NotificationWriter,
  type NotificationType,
} from "../shop-notifications/notification-writer.service.js"
import {
  OrderLifecycleService,
  type StoreOrderKey,
} from "../shop-orders/order-lifecycle.service.js"
import {
  DAY_MS,
  addMs,
  parseDeliveryWindow,
  simulatedDeliveryAt,
  vietnamDate,
} from "../shop-orders/order-transitions.js"
import {
  decodeCursor,
  displayCode,
  encodeCursor,
  nextId,
  toSecond,
  vietnamDayStart,
} from "../shop-orders/order-values.js"
import { exceedsEvidenceLimit } from "../shop-support/participant-history.js"
import {
  sellerOrderInclude,
  toSellerOrderDetail,
  toSellerOrderSummary,
  toSellerReturnDetail,
  toSellerReturnSummary,
  type SellerOrderRow,
} from "./seller-orders.mapper.js"
import { sellerVisibleOrder } from "./store-order-closure.service.js"

type Tx = Prisma.TransactionClient
export type SellerOrderQuery = z.infer<
  typeof SellerOrdersListSellerOrdersQueryParams
>
export type SellerReturnQuery = z.infer<
  typeof SellerReturnsListSellerReturnsQueryParams
>
type ShipmentInput = z.infer<typeof SellerOrdersUpdateSellerShipmentStatusBody>
type RefusalInput = z.infer<typeof SellerOrdersRefuseSellerReturnBody>

function notFound(message = "Không tìm thấy đơn hàng"): never {
  throw new NotFoundException({ code: "NOT_FOUND", message })
}

function noReturn(): never {
  notFound("Đơn shop chưa có yêu cầu hoàn hàng")
}

function conflict(code: string, message: string): never {
  throw new ConflictException({ code, message })
}

function expired(): never {
  conflict(
    "RETURN_RESPONSE_EXPIRED",
    "Đã quá hạn phản hồi, yêu cầu hoàn hàng đã được tự chấp nhận"
  )
}

function invalid(message: string): never {
  throw new BadRequestException({ code: "VALIDATION_ERROR", message })
}

function insensitive(search: string) {
  return { contains: search, mode: "insensitive" as const }
}

/**
 * S-024–S-031: đơn shop và hoàn hàng của gian hàng thuộc người bán trong phiên (R-07).
 * Chuyển trạng thái, hoàn tiền, giải ngân và mốc hạn dùng chung OrderLifecycleService
 * với luồng người mua; các mốc đến hạn được áp khi đọc/ghi vì chưa có scheduler.
 */
@Injectable()
export class SellerOrdersService {
  constructor(
    private readonly db: PrismaService,
    private readonly lifecycle: OrderLifecycleService,
    private readonly notifications: NotificationWriter,
    private readonly media: MediaService,
    private readonly config: ConfigService
  ) {}

  /** Gian hàng phải thuộc người bán; không thuộc trả 404 để tránh dò ID. */
  private async store(tx: Tx | PrismaService, seller: bigint, store: bigint) {
    const row = await tx.cuaHang.findFirst({
      where: { idCuaHang: store, idNguoiBan: seller },
      select: { trangThai: true },
    })
    if (!row) notFound("Không tìm thấy gian hàng")
    return { active: row.trangThai === "HoatDong" }
  }

  private load(tx: Tx | PrismaService, key: StoreOrderKey) {
    return tx.donHangRieng.findFirst({
      where: { AND: [key, sellerVisibleOrder] },
      include: sellerOrderInclude,
    })
  }

  /** Kiểm tra quyền, áp mốc đến hạn rồi đọc lại đơn trong cùng transaction. */
  private async settled(tx: Tx, seller: bigint, key: StoreOrderKey, now: Date) {
    const store = await this.store(tx, seller, key.idCuaHang)
    if (!(await this.load(tx, key))) notFound()
    await this.lifecycle.settle(tx, key, now)
    return { store, row: (await this.load(tx, key)) ?? notFound() }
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

  private notifyBuyer(
    tx: Tx,
    row: SellerOrderRow,
    input: {
      type: NotificationType
      kind: "order" | "return"
      title: string
      content: string
      now: Date
    }
  ) {
    return this.notifications.notify(
      {
        userId: row.donHang.idNguoiMua,
        type: input.type,
        title: input.title,
        content: input.content,
        target: { kind: input.kind, id: `${row.idDonHang}:${row.idCuaHang}` },
        sentAt: toSecond(input.now),
      },
      tx
    )
  }

  async list(
    seller: bigint,
    store: bigint,
    query: SellerOrderQuery,
    now = new Date()
  ) {
    const from = query.from ? vietnamDayStart(query.from) : undefined
    const to = query.to ? vietnamDayStart(query.to) : undefined
    if (from === null || to === null) invalid("Ngày không hợp lệ")
    if (from && to && from > to) invalid("from phải trước hoặc bằng to")
    const cursor = query.cursor ? decodeCursor(query.cursor, 2) : undefined
    if (cursor === null) invalid("cursor không hợp lệ")

    await this.store(this.db, seller, store)
    await this.lifecycle.settleStore(store, now)

    const placed: Prisma.DateTimeFilter = {}
    if (from) placed.gte = from
    if (to) placed.lt = addMs(to, DAY_MS)
    const search = query.search?.trim()
    const filters: Prisma.DonHangRiengWhereInput[] = [
      { idCuaHang: store },
      sellerVisibleOrder,
      { donHang: { thoiGianDat: placed } },
    ]
    if (query.status) filters.push({ trangThaiDon: query.status })
    if (query.paymentMethod)
      filters.push({ donHang: { phuongThuc: query.paymentMethod } })
    if (search)
      filters.push({
        OR: [
          { maDonHangRieng: insensitive(search) },
          { donHang: { maDonHang: insensitive(search) } },
          {
            donHang: {
              nguoiMua: { nguoiDung: { hoTen: insensitive(search) } },
            },
          },
        ],
      })
    const where: Prisma.DonHangRiengWhereInput = { AND: filters }
    let page = where
    if (cursor) {
      const [time, order] = cursor.map((part) => BigInt(part)) as [
        bigint,
        bigint,
      ]
      const at = new Date(Number(time))
      page = {
        AND: [
          ...filters,
          {
            OR: [
              { donHang: { thoiGianDat: { lt: at } } },
              { donHang: { thoiGianDat: at }, idDonHang: { lt: order } },
            ],
          },
        ],
      }
    }
    const limit = query.limit
    const [rows, total] = await Promise.all([
      this.db.donHangRieng.findMany({
        where: page,
        include: sellerOrderInclude,
        orderBy: [{ donHang: { thoiGianDat: "desc" } }, { idDonHang: "desc" }],
        take: limit + 1,
      }),
      this.db.donHangRieng.count({ where }),
    ])
    const items = rows.slice(0, limit)
    const last = items[items.length - 1]
    return {
      nextCursor:
        rows.length > limit && last
          ? encodeCursor([last.donHang.thoiGianDat.getTime(), last.idDonHang])
          : null,
      total,
      items: items.map(toSellerOrderSummary),
    }
  }

  async detail(seller: bigint, key: StoreOrderKey, now = new Date()) {
    const { store, row } = await this.db.$transaction((tx) =>
      this.settled(tx, seller, key, now)
    )
    return toSellerOrderDetail(row, now, store.active)
  }

  /** S-026: ChoXacNhan → DangChuanBi; gọi lặp khi đã DangChuanBi trả kết quả hiện tại. */
  async confirm(seller: bigint, key: StoreOrderKey, now = new Date()) {
    const { store, row } = await this.write(async (tx) => {
      const current = await this.settled(tx, seller, key, now)
      if (current.row.trangThaiDon === "DangChuanBi") return current
      if (current.row.trangThaiDon !== "ChoXacNhan")
        conflict(
          "ORDER_STATUS_CONFLICT",
          "Chỉ xác nhận được đơn shop đang chờ xác nhận"
        )
      if (!current.store.active)
        conflict("STORE_NOT_ACTIVE", "Gian hàng không ở trạng thái hoạt động")
      const time = toSecond(now)
      const updated = await tx.donHangRieng.updateMany({
        where: { ...key, trangThaiDon: "ChoXacNhan" },
        data: {
          trangThaiDon: "DangChuanBi",
          thoiGianXacNhan: now,
          version: { increment: 1 },
          updatedAt: time,
        },
      })
      if (updated.count !== 1)
        conflict("ORDER_STATUS_CONFLICT", "Đơn hàng vừa thay đổi trạng thái")
      await this.lifecycle.addEvent(tx, key, "XacNhan", "NguoiBan", now)
      await this.notifyBuyer(tx, current.row, {
        type: "DonHang",
        kind: "order",
        title: "Shop đã xác nhận đơn",
        content: `Đơn ${current.row.maDonHangRieng ?? key.idDonHang} đang được chuẩn bị`,
        now,
      })
      return { ...current, row: (await this.load(tx, key)) ?? notFound() }
    })
    return toSellerOrderDetail(row, now, store.active)
  }

  /** S-027: từ chối đơn ChoXacNhan với lý do → DaHuy, trả tồn, hoàn vào Ví Anhà (R-12, R-15). */
  async reject(
    seller: bigint,
    key: StoreOrderKey,
    reason: string,
    now = new Date()
  ) {
    const text = reason.trim()
    const { store, row } = await this.write(async (tx) => {
      const current = await this.settled(tx, seller, key, now)
      if (
        current.row.trangThaiDon === "DaHuy" &&
        current.row.nguoiHuy === "NguoiBan"
      )
        return current
      if (current.row.trangThaiDon !== "ChoXacNhan")
        conflict(
          "ORDER_STATUS_CONFLICT",
          "Chỉ từ chối được đơn shop đang chờ xác nhận"
        )
      const done = await this.lifecycle.cancelStoreOrder(tx, key, {
        actor: "NguoiBan",
        reason: text,
        at: now,
        from: ["ChoXacNhan"],
        eventType: "TuChoi",
      })
      if (!done)
        conflict("ORDER_STATUS_CONFLICT", "Đơn hàng vừa thay đổi trạng thái")
      await this.notifyBuyer(tx, current.row, {
        type: "DonHang",
        kind: "order",
        title: "Shop từ chối đơn",
        content: `Đơn ${current.row.maDonHangRieng ?? key.idDonHang} bị shop từ chối: ${text}`,
        now,
      })
      return { ...current, row: (await this.load(tx, key)) ?? notFound() }
    })
    return toSellerOrderDetail(row, now, store.active)
  }

  /**
   * S-028: DangChuanBi → DangGiao, mã vận đơn tùy chọn (R-13). Gọi lặp khi đã DangGiao
   * chỉ ghi mã vận đơn nếu trước đó trống. Giả lập giao: bốc mốc giao xong ngẫu nhiên
   * 2–5 ngày sau bàn giao (môi trường kiểm thử rút ngắn bằng SIMULATED_DELIVERY_MINUTES);
   * tới mốc đơn tự chuyển DaGiao khi đơn được đọc lại (xem dueTimers).
   */
  async ship(
    seller: bigint,
    key: StoreOrderKey,
    input: ShipmentInput,
    now = new Date()
  ) {
    const { store, row } = await this.write(async (tx) => {
      const current = await this.settled(tx, seller, key, now)
      const time = toSecond(now)
      if (current.row.trangThaiDon === "DangGiao") {
        if (input.trackingCode && !current.row.maVanDon)
          await tx.donHangRieng.updateMany({
            where: { ...key, trangThaiDon: "DangGiao", maVanDon: null },
            data: { maVanDon: input.trackingCode, updatedAt: time },
          })
        return { ...current, row: (await this.load(tx, key)) ?? notFound() }
      }
      if (current.row.trangThaiDon !== "DangChuanBi")
        conflict(
          "ORDER_STATUS_CONFLICT",
          "Chỉ chuyển Đang giao khi đơn shop đang chuẩn bị"
        )
      if (!current.store.active)
        conflict("STORE_NOT_ACTIVE", "Gian hàng không ở trạng thái hoạt động")
      const deliveryDueAt = simulatedDeliveryAt(
        now,
        Math.random,
        parseDeliveryWindow(
          this.config.get<string>("SIMULATED_DELIVERY_MINUTES")
        )
      )
      const updated = await tx.donHangRieng.updateMany({
        where: { ...key, trangThaiDon: "DangChuanBi" },
        data: {
          trangThaiDon: "DangGiao",
          thoiGianBanGiao: now,
          hanGiaoGiaLap: deliveryDueAt,
          ngayGiaoDuKien: vietnamDate(deliveryDueAt),
          maVanDon: input.trackingCode ?? null,
          version: { increment: 1 },
          updatedAt: time,
        },
      })
      if (updated.count !== 1)
        conflict("ORDER_STATUS_CONFLICT", "Đơn hàng vừa thay đổi trạng thái")
      await this.lifecycle.addEvent(tx, key, "GiaoVanChuyen", "NguoiBan", now, {
        description: input.trackingCode
          ? `Mã vận đơn: ${input.trackingCode}`
          : null,
      })
      await this.notifyBuyer(tx, current.row, {
        type: "DonHang",
        kind: "order",
        title: "Đơn hàng đang được giao",
        content: `Đơn ${current.row.maDonHangRieng ?? key.idDonHang} đã bàn giao cho đơn vị vận chuyển`,
        now,
      })
      return { ...current, row: (await this.load(tx, key)) ?? notFound() }
    })
    return toSellerOrderDetail(row, now, store.active)
  }

  async listReturns(
    seller: bigint,
    store: bigint,
    query: SellerReturnQuery,
    now = new Date()
  ) {
    const cursor = query.cursor ? decodeCursor(query.cursor, 2) : undefined
    if (cursor === null) invalid("cursor không hợp lệ")
    await this.store(this.db, seller, store)
    await this.lifecycle.settleStore(store, now)

    const search = query.search?.trim()
    const filters: Prisma.DonHangRiengWhereInput[] = [
      { idCuaHang: store },
      sellerVisibleOrder,
      {
        hoanHang: query.status
          ? { is: { trangThai: query.status } }
          : { isNot: null },
      },
    ]
    if (search)
      filters.push({
        OR: [
          { hoanHang: { is: { maHoanHang: insensitive(search) } } },
          { maDonHangRieng: insensitive(search) },
          { donHang: { maDonHang: insensitive(search) } },
          {
            donHang: {
              nguoiMua: { nguoiDung: { hoTen: insensitive(search) } },
            },
          },
        ],
      })
    const where: Prisma.DonHangRiengWhereInput = { AND: filters }
    let page = where
    if (cursor) {
      const [time, order] = cursor.map((part) => BigInt(part)) as [
        bigint,
        bigint,
      ]
      const at = new Date(Number(time))
      page = {
        AND: [
          ...filters,
          {
            OR: [
              { hoanHang: { is: { thoiGianGui: { lt: at } } } },
              {
                hoanHang: { is: { thoiGianGui: at } },
                idDonHang: { lt: order },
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
        include: sellerOrderInclude,
        orderBy: [{ hoanHang: { thoiGianGui: "desc" } }, { idDonHang: "desc" }],
        take: limit + 1,
      }),
      this.db.donHangRieng.count({ where }),
    ])
    const items = rows.slice(0, limit)
    const last = items[items.length - 1]
    return {
      nextCursor:
        rows.length > limit && last?.hoanHang
          ? encodeCursor([last.hoanHang.thoiGianGui.getTime(), last.idDonHang])
          : null,
      total,
      items: items.flatMap((row) => toSellerReturnSummary(row) ?? []),
    }
  }

  async getReturn(seller: bigint, key: StoreOrderKey, now = new Date()) {
    const { row } = await this.db.$transaction((tx) =>
      this.settled(tx, seller, key, now)
    )
    return toSellerReturnDetail(row) ?? noReturn()
  }

  /**
   * Đọc phiếu để người bán phản hồi (S-030, S-031). Quá hạn 3 ngày trả 409
   * RETURN_RESPONSE_EXPIRED; mốc tự chấp nhận được áp ở lần đọc sau vì lỗi hoàn tác
   * transaction hiện tại.
   */
  private async forResponse(
    tx: Tx,
    seller: bigint,
    key: StoreOrderKey,
    now: Date
  ) {
    await this.store(tx, seller, key.idCuaHang)
    if (!(await this.load(tx, key))) notFound()
    const timers = await this.lifecycle.pendingTimers(tx, key, now)
    if (timers.some((timer) => timer.kind === "autoAcceptReturn")) expired()
    await this.lifecycle.applyTimers(tx, key, timers)
    const current = (await this.load(tx, key)) ?? notFound()
    return { current, ret: current.hoanHang ?? noReturn() }
  }

  /**
   * S-030: chấp nhận phiếu ChoNguoiBan trước hạn 3 ngày → ChoGuiTra (R-19, R-24). Gọi lặp
   * khi shop đã chấp nhận trả kết quả hiện tại; phiếu đã tự chấp nhận trả 409.
   */
  async acceptReturn(seller: bigint, key: StoreOrderKey, now = new Date()) {
    const row = await this.write(async (tx) => {
      const { current, ret } = await this.forResponse(tx, seller, key, now)
      if (ret.trangThai === "ChoGuiTra" && ret.cachXuLy === "NguoiBan")
        return current
      if (ret.trangThai === "ChoGuiTra" && ret.cachXuLy === "TuDong") expired()
      if (ret.trangThai !== "ChoNguoiBan")
        conflict(
          "RETURN_STATUS_CONFLICT",
          "Phiếu hoàn hàng không ở trạng thái chờ người bán phản hồi"
        )
      if (!(await this.lifecycle.acceptReturn(tx, key, "NguoiBan", now)))
        conflict("RETURN_STATUS_CONFLICT", "Phiếu hoàn hàng vừa thay đổi")
      await this.notifyBuyer(tx, current, {
        type: "DonHang",
        kind: "return",
        title: "Yêu cầu hoàn hàng được chấp nhận",
        content: `Shop chấp nhận hoàn đơn ${current.maDonHangRieng ?? key.idDonHang}; vui lòng gửi hàng trả trong 7 ngày`,
        now,
      })
      return (await this.load(tx, key)) ?? notFound()
    })
    return toSellerReturnDetail(row) ?? noReturn()
  }

  /**
   * S-031: từ chối phiếu ChoNguoiBan trước hạn → DangTranhChap và mở tranh chấp
   * dispute:orderId:storeId cho sàn phân xử (R-24). Cập nhật có điều kiện trên phiếu khóa
   * hồ sơ trước khi đếm bằng chứng nên tổng URL cả hồ sơ không vượt 6 khi gửi đồng thời.
   */
  async refuseReturn(
    seller: bigint,
    key: StoreOrderKey,
    input: RefusalInput,
    now = new Date()
  ) {
    // Mã phiếu hoàn đọc ngoài giao dịch để chuyển bằng chứng tạm vào anha/ho-so/<HH…>.
    const ret = await this.db.hoanHang.findFirst({
      where: { ...key, donHangRieng: { cuaHang: { idNguoiBan: seller } } },
      select: { maHoanHang: true },
    })
    const moves = ret?.maHoanHang
      ? evidenceMoves(ret.maHoanHang, input.evidenceUrls)
      : []
    return this.media.commit(seller, moves, (resolve) =>
      this.refuse(
        seller,
        key,
        input,
        (input.evidenceUrls ?? []).map((url) => resolve(url)),
        now
      )
    )
  }

  private async refuse(
    seller: bigint,
    key: StoreOrderKey,
    input: RefusalInput,
    urls: string[],
    now: Date
  ) {
    const reason = input.reason.trim()
    const row = await this.write(async (tx) => {
      const { current, ret } = await this.forResponse(tx, seller, key, now)
      if (ret.trangThai !== "ChoNguoiBan")
        conflict(
          "RETURN_STATUS_CONFLICT",
          "Phiếu hoàn hàng không ở trạng thái chờ người bán phản hồi"
        )
      const locked = await tx.hoanHang.updateMany({
        where: { ...key, trangThai: "ChoNguoiBan" },
        data: {
          trangThai: "DangTranhChap",
          lyDoTuChoi: reason,
          thoiGianTuChoi: now,
          thoiGianPhanHoi: toSecond(now),
          updatedAt: toSecond(now),
        },
      })
      if (locked.count !== 1)
        conflict("RETURN_STATUS_CONFLICT", "Phiếu hoàn hàng vừa thay đổi")
      if (urls.length) {
        const existing = await tx.bangChungHoSo.findMany({
          where: key,
          select: { urls: true },
        })
        const used = existing.reduce((sum, item) => sum + item.urls.length, 0)
        if (exceedsEvidenceLimit(used, urls.length))
          conflict(
            "EVIDENCE_LIMIT_EXCEEDED",
            "Tổng URL bằng chứng của hồ sơ vượt quá 6"
          )
        await tx.bangChungHoSo.create({
          data: {
            idBangChung: nextId(),
            ...key,
            idNguoiGui: seller,
            benGui: "CuaHang",
            nguon: "TuChoi",
            urls,
            thoiGianGui: now,
          },
        })
      }
      await tx.tranhChap.create({
        data: {
          ...key,
          maTranhChap: displayCode("TC", now),
          trangThaiTranhChap: "ChoXuLy",
          thoiGianMo: toSecond(now),
          updatedAt: toSecond(now),
        },
      })
      await this.lifecycle.addEvent(tx, key, "TuChoiHoan", "NguoiBan", now, {
        description: reason,
      })
      await this.notifyBuyer(tx, current, {
        type: "TranhChap",
        kind: "return",
        title: "Shop từ chối yêu cầu hoàn hàng",
        content: `Shop từ chối hoàn đơn ${current.maDonHangRieng ?? key.idDonHang}; sàn sẽ xem bằng chứng và phân xử`,
        now,
      })
      return (await this.load(tx, key)) ?? notFound()
    })
    return toSellerReturnDetail(row) ?? noReturn()
  }

  /**
   * S-030: xác nhận đã nhận hàng trả khi phiếu DangGuiTra → HoanTat, hoàn toàn bộ khoản
   * đã thu vào Ví Anhà (R-15), đơn shop → DaHoanTien. Gọi lặp khi đã HoanTat trả 200.
   */
  async confirmReturnReceipt(
    seller: bigint,
    key: StoreOrderKey,
    now = new Date()
  ) {
    const row = await this.write(async (tx) => {
      const { row: current } = await this.settled(tx, seller, key, now)
      const ret = current.hoanHang ?? noReturn()
      if (ret.trangThai === "HoanTat" && ret.thoiGianNhanTra) return current
      if (ret.trangThai !== "DangGuiTra")
        conflict(
          "RETURN_STATUS_CONFLICT",
          "Chỉ xác nhận nhận hàng trả khi người mua đã gửi hàng"
        )
      const time = toSecond(now)
      const updated = await tx.hoanHang.updateMany({
        where: { ...key, trangThai: "DangGuiTra" },
        data: {
          trangThai: "HoanTat",
          thoiGianNhanTra: now,
          thoiGianHoanTat: time,
          updatedAt: time,
        },
      })
      if (updated.count !== 1)
        conflict("RETURN_STATUS_CONFLICT", "Phiếu hoàn hàng vừa thay đổi")
      await this.lifecycle.addEvent(tx, key, "NhanHangTra", "NguoiBan", now)
      const moved = await tx.donHangRieng.updateMany({
        where: { ...key, trangThaiDon: "DangHoanHang" },
        data: {
          trangThaiDon: "DaHoanTien",
          version: { increment: 1 },
          updatedAt: time,
        },
      })
      if (moved.count !== 1)
        conflict("ORDER_STATUS_CONFLICT", "Đơn hàng vừa thay đổi trạng thái")
      const totals = await this.lifecycle.totals(tx, key)
      await this.lifecycle.refund(
        tx,
        key,
        current.donHang.idNguoiMua,
        totals.total,
        now
      )
      await this.notifyBuyer(tx, current, {
        type: "HoanTien",
        kind: "return",
        title: "Đã hoàn tiền vào Ví Anhà",
        content: `Shop đã nhận hàng trả của đơn ${current.maDonHangRieng ?? key.idDonHang}; tiền được hoàn vào Ví Anhà`,
        now,
      })
      return (await this.load(tx, key)) ?? notFound()
    })
    return toSellerReturnDetail(row) ?? noReturn()
  }
}
