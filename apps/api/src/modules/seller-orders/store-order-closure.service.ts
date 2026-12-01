import { Injectable } from "@nestjs/common"
import type { Prisma } from "../../../generated/prisma/client.js"
import { NotificationWriter } from "../shop-notifications/notification-writer.service.js"
import { OrderLifecycleService } from "../shop-orders/order-lifecycle.service.js"
import { toSecond } from "../shop-orders/order-values.js"

/**
 * Người bán không thấy đơn VNPay chưa thanh toán thành công hoặc đã hủy do VNPay thất
 * bại/hết hạn (R-20). Đơn VNPay đã thanh toán giữ trạng thái ThanhCong kể cả khi đơn
 * shop bị hủy/hoàn tiền sau đó.
 */
export const sellerVisibleOrder = {
  donHang: {
    OR: [{ phuongThuc: { not: "QR" } }, { trangThai: "ThanhCong" }],
  },
} satisfies Prisma.DonHangRiengWhereInput

export type StoreClosureCause = "TamDong" | "BiKhoa"

const REASONS: Record<StoreClosureCause, string> = {
  TamDong: "Gian hàng tạm đóng",
  BiKhoa: "Gian hàng bị khóa",
}

/**
 * R-20: khi gian hàng chuyển TamDong hoặc BiKhoa, hủy các đơn shop ChoXacNhan và
 * DangChuanBi (nguoiHuy = HeThong), trả tồn và hoàn khoản đã thu vào Ví Anhà; đơn
 * DangGiao tiếp tục. Provider công khai để luồng đổi trạng thái gian hàng (người bán
 * tạm đóng, Admin khóa) gọi trong cùng transaction với việc đổi trạng thái.
 */
@Injectable()
export class StoreOrderClosureService {
  constructor(
    private readonly lifecycle: OrderLifecycleService,
    private readonly notifications: NotificationWriter
  ) {}

  async cancelOpenOrders(
    tx: Prisma.TransactionClient,
    storeId: bigint,
    cause: StoreClosureCause,
    now = new Date()
  ) {
    const reason = REASONS[cause]
    const rows = await tx.donHangRieng.findMany({
      where: {
        AND: [
          {
            idCuaHang: storeId,
            trangThaiDon: { in: ["ChoXacNhan", "DangChuanBi"] },
          },
          sellerVisibleOrder,
        ],
      },
      select: {
        idDonHang: true,
        idCuaHang: true,
        maDonHangRieng: true,
        donHang: { select: { idNguoiMua: true } },
      },
    })
    let cancelled = 0
    for (const row of rows) {
      const key = { idDonHang: row.idDonHang, idCuaHang: row.idCuaHang }
      const done = await this.lifecycle.cancelStoreOrder(tx, key, {
        actor: "HeThong",
        reason,
        at: now,
        from: ["ChoXacNhan", "DangChuanBi"],
      })
      if (!done) continue
      cancelled += 1
      await this.notifications.notify(
        {
          userId: row.donHang.idNguoiMua,
          type: "DonHang",
          title: "Đơn hàng đã bị hủy",
          content: `Đơn ${row.maDonHangRieng ?? row.idDonHang} bị hủy do ${reason.toLowerCase()}; khoản đã thanh toán được hoàn vào Ví Anhà`,
          target: { kind: "order", id: `${row.idDonHang}:${row.idCuaHang}` },
          sentAt: toSecond(now),
        },
        tx
      )
    }
    return cancelled
  }
}
