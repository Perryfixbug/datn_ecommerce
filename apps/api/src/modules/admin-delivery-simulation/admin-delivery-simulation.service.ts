import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import type { z } from "zod"
import {
  DeliverySimulationDeliverShippingOrderResponse,
  DeliverySimulationGetDeliverySimulationStatusResponse,
  DeliverySimulationListShippingOrdersQueryParams,
  DeliverySimulationListShippingOrdersResponse,
} from "../../../../../packages/api-contract/src/generated/admin.js"
import { Prisma } from "../../../generated/prisma/client.js"
import { storeId } from "../../common/store-id.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import {
  OrderLifecycleService,
  type StoreOrderKey,
} from "../shop-orders/order-lifecycle.service.js"
import { storeOrderTotals } from "../shop-orders/order-transitions.js"
import { iso, vnd } from "../shop-orders/order-values.js"

export type ShippingOrderQuery = z.infer<
  typeof DeliverySimulationListShippingOrdersQueryParams
>
type ShippingOrderPage = z.infer<
  typeof DeliverySimulationListShippingOrdersResponse
>
type DeliveredOrder = z.infer<
  typeof DeliverySimulationDeliverShippingOrderResponse
>
type SimulationStatus = z.infer<
  typeof DeliverySimulationGetDeliverySimulationStatusResponse
>

/** Biến môi trường bật công cụ; chỉ đúng chuỗi "true" mới bật. */
export const DELIVERY_SIMULATION_ENV = "DELIVERY_SIMULATION_TOOLS"

const shippingSelect = {
  idDonHang: true,
  idCuaHang: true,
  maDonHangRieng: true,
  thoiGianBanGiao: true,
  hanGiaoGiaLap: true,
  phiVanChuyen: true,
  donHang: { select: { maDonHang: true, tenNguoiNhan: true } },
  cuaHang: { select: { tenShop: true } },
  danhSachChiTietDonHang: {
    select: { soLuong: true, donGia: true, giamGiaPhanBo: true },
  },
} satisfies Prisma.DonHangRiengSelect

type ShippingRow = Prisma.DonHangRiengGetPayload<{
  select: typeof shippingSelect
}>

function toShippingOrder(row: ShippingRow) {
  const lines = row.danhSachChiTietDonHang
  const totals = storeOrderTotals(
    lines.map((line) => ({
      quantity: line.soLuong,
      unitPrice: vnd(line.donGia),
      discount: vnd(line.giamGiaPhanBo),
    })),
    vnd(row.phiVanChuyen)
  )
  return {
    orderId: row.idDonHang.toString(),
    storeId: row.idCuaHang.toString(),
    orderCode: row.donHang.maDonHang,
    storeOrderCode: row.maDonHangRieng,
    storeName: row.cuaHang.tenShop,
    recipientName: row.donHang.tenNguoiNhan,
    shippedAt: iso(row.thoiGianBanGiao),
    simulatedDeliveryAt: iso(row.hanGiaoGiaLap),
    itemCount: lines.reduce((sum, line) => sum + line.soLuong, 0),
    total: totals.total.toString(),
  }
}

/** Cursor "orderId:storeId" → điều kiện lấy các đơn shop đứng sau theo thứ tự giảm dần. */
function afterCursor(cursor: string): Prisma.DonHangRiengWhereInput {
  const [order, store] = cursor.split(":")
  const idDonHang = storeId(order!)
  const idCuaHang = storeId(store!)
  return {
    OR: [
      { idDonHang: { lt: idDonHang } },
      { idDonHang, idCuaHang: { lt: idCuaHang } },
    ],
  }
}

/**
 * Công cụ Admin tua nhanh giao hàng giả lập (R-13) cho demo/kiểm thử. Bật bằng
 * DELIVERY_SIMULATION_TOOLS=true; khi tắt, danh sách và giao ngay trả 404 để công cụ
 * không lộ ra ở môi trường thật. Giao ngay dùng lại `markDelivered` của luồng tự động
 * nên sự kiện, thông báo người mua và hạn nhận hàng 7 ngày giống hệt khi tới mốc.
 */
@Injectable()
export class AdminDeliverySimulationService {
  constructor(
    private readonly db: PrismaService,
    private readonly lifecycle: OrderLifecycleService,
    private readonly config: ConfigService
  ) {}

  private enabled() {
    return this.config.get<string>(DELIVERY_SIMULATION_ENV) === "true"
  }

  status(): SimulationStatus {
    return { enabled: this.enabled() }
  }

  private assertEnabled() {
    if (!this.enabled())
      throw new NotFoundException({
        code: "NOT_FOUND",
        message: "Không tìm thấy tài nguyên",
      })
  }

  async list(query: ShippingOrderQuery): Promise<ShippingOrderPage> {
    this.assertEnabled()
    const q = query.q?.trim()
    const scope: Prisma.DonHangRiengWhereInput = {
      trangThaiDon: "DangGiao",
      ...(q && {
        OR: [
          { maDonHangRieng: { contains: q, mode: "insensitive" } },
          { donHang: { maDonHang: { contains: q, mode: "insensitive" } } },
        ],
      }),
    }
    const page = query.cursor
      ? { AND: [scope, afterCursor(query.cursor)] }
      : scope
    return this.db.$transaction(
      async (tx) => {
        const total = await tx.donHangRieng.count({ where: scope })
        const rows = await tx.donHangRieng.findMany({
          where: page,
          orderBy: [{ idDonHang: "desc" }, { idCuaHang: "desc" }],
          take: query.limit + 1,
          select: shippingSelect,
        })
        const items = rows.slice(0, query.limit).map(toShippingOrder)
        const last = items.at(-1)
        return {
          items,
          total,
          nextCursor:
            rows.length > query.limit && last
              ? `${last.orderId}:${last.storeId}`
              : null,
        }
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
    )
  }

  /**
   * DangGiao → DaGiao ngay. Mốc giả lập đã qua thì ghi đúng mốc đó (như luồng tự động
   * áp khi đọc đơn); chưa tới thì ghi thời điểm gọi. Cập nhật có điều kiện theo trạng
   * thái nguồn nên gọi lặp hoặc đồng thời trả 409, không tạo sự kiện/thông báo hai lần.
   */
  async deliver(key: StoreOrderKey, now = new Date()): Promise<DeliveredOrder> {
    this.assertEnabled()
    try {
      return await this.db.$transaction(
        async (tx) => {
          const row = await this.lifecycle.loadClock(tx, key)
          if (!row)
            throw new NotFoundException({
              code: "NOT_FOUND",
              message: "Không tìm thấy đơn hàng",
            })
          if (row.trangThaiDon !== "DangGiao") this.conflict()
          const due = row.hanGiaoGiaLap
          const at = due && due <= now ? due : now
          if (!(await this.lifecycle.markDelivered(tx, key, at)))
            this.conflict()
          const after = await tx.donHangRieng.findUnique({
            where: { idDonHang_idCuaHang: key },
            select: {
              maDonHangRieng: true,
              thoiGianGiao: true,
              hanNhanHang: true,
            },
          })
          if (!after?.thoiGianGiao || !after.hanNhanHang) this.conflict()
          return {
            orderId: key.idDonHang.toString(),
            storeId: key.idCuaHang.toString(),
            storeOrderCode: after.maDonHangRieng,
            status: "DaGiao" as const,
            deliveredAt: after.thoiGianGiao.toISOString(),
            receiptDeadlineAt: after.hanNhanHang.toISOString(),
          }
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      )
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ["P2002", "P2034"].includes(error.code)
      )
        this.conflict()
      throw error
    }
  }

  private conflict(): never {
    throw new ConflictException({
      code: "ORDER_STATUS_CONFLICT",
      message: "Đơn shop không còn ở trạng thái Đang giao; tải lại danh sách",
    })
  }
}
