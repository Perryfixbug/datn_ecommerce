import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import { randomBytes } from "node:crypto"
import type { z } from "zod"
import {
  ReturnDisputesDecideReturnDisputeBody,
  ReturnDisputesDecideReturnDisputeResponse,
} from "../../../../../packages/api-contract/src/generated/admin.js"
import { Prisma } from "../../../generated/prisma/client.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { NotificationWriter } from "../shop-notifications/notification-writer.service.js"
import { OrderLifecycleService } from "../shop-orders/order-lifecycle.service.js"
import { BUYER_SHIP_BACK_MS, addMs } from "../shop-orders/order-transitions.js"
import { toSecond } from "../shop-orders/order-values.js"

export type DecisionInput = z.infer<
  typeof ReturnDisputesDecideReturnDisputeBody
>
type DecisionResult = z.infer<typeof ReturnDisputesDecideReturnDisputeResponse>
const MAX_ID = 9223372036854775807n
const nextId = () => randomBytes(8).readBigUInt64BE() & MAX_ID || 1n

function parseDisputeId(value: string) {
  const match = /^dispute:([1-9][0-9]{0,18}):([1-9][0-9]{0,18})$/.exec(value)
  if (!match || BigInt(match[1]!) > MAX_ID || BigInt(match[2]!) > MAX_ID) {
    throw new BadRequestException({
      code: "VALIDATION_ERROR",
      message: "ID tranh chấp không hợp lệ",
    })
  }
  return { idDonHang: BigInt(match[1]!), idCuaHang: BigInt(match[2]!) }
}

@Injectable()
export class AdminReturnDisputesService {
  constructor(
    private readonly db: PrismaService,
    private readonly lifecycle: OrderLifecycleService,
    private readonly notifications: NotificationWriter
  ) {}

  /**
   * A-033 theo R-24: phân xử trước, gửi hàng sau. Tranh chấp, phiếu hoàn, đơn shop,
   * giải ngân, sự kiện đơn, lịch sử và thông báo hai bên ghi trong cùng giao dịch;
   * mọi cập nhật có điều kiện theo trạng thái nguồn nên phân xử lặp trả 409.
   */
  async decide(
    disputeId: string,
    actorId: bigint,
    input: DecisionInput,
    now = new Date()
  ): Promise<DecisionResult> {
    const ids = parseDisputeId(disputeId)
    const reason = input.reason.trim()
    try {
      return await this.db.$transaction(
        async (tx) => {
          const dispute = await tx.tranhChap.findUnique({
            where: { idDonHang_idCuaHang: ids },
            select: { trangThaiTranhChap: true },
          })
          if (!dispute)
            throw new NotFoundException({
              code: "NOT_FOUND",
              message: "Không tìm thấy tranh chấp",
            })
          if (dispute.trangThaiTranhChap !== "ChoXuLy") this.conflict()
          const order = await tx.donHangRieng.findUnique({
            where: { idDonHang_idCuaHang: ids },
            select: {
              maDonHangRieng: true,
              donHang: { select: { idNguoiMua: true } },
              cuaHang: { select: { idNguoiBan: true } },
            },
          })
          if (!order) this.conflict()

          const time = toSecond(now)
          const updated = await tx.tranhChap.updateMany({
            where: { ...ids, trangThaiTranhChap: "ChoXuLy" },
            data: {
              trangThaiTranhChap: "DaPhanQuyet",
              ketQua: input.outcome,
              lyDoPhanQuyet: reason,
              idNhanVien: actorId,
              thoiDiemPhanXu: time,
              updatedAt: time,
            },
          })
          if (updated.count !== 1) this.conflict()

          const buyerWins = input.outcome === "NguoiMuaThang"
          const shipDeadline = buyerWins
            ? addMs(time, BUYER_SHIP_BACK_MS)
            : null
          // Chỉ phiếu DangTranhChap mới được phân xử; đơn shop giữ DangHoanHang khi người mua thắng.
          const ret = await tx.hoanHang.updateMany({
            where: { ...ids, trangThai: "DangTranhChap" },
            data: buyerWins
              ? {
                  trangThai: "ChoGuiTra",
                  ketQua: input.outcome,
                  cachXuLy: "NhanVien",
                  thoiGianChapNhan: time,
                  hanGuiTra: shipDeadline,
                  updatedAt: time,
                }
              : {
                  trangThai: "TuChoi",
                  ketQua: input.outcome,
                  cachXuLy: "NhanVien",
                  thoiGianHoanTat: time,
                  updatedAt: time,
                },
          })
          if (ret.count !== 1) this.conflict()
          await this.lifecycle.addEvent(
            tx,
            ids,
            "PhanQuyet",
            "NhanVienSan",
            now,
            {
              description: buyerWins
                ? "Sàn phân xử người mua thắng; người mua gửi hàng trả trong 7 ngày"
                : "Sàn phân xử người bán thắng; từ chối hoàn hàng",
            }
          )
          // NguoiBanThang: đơn shop DangHoanHang → DaNhan và giải ngân một lần (R-09).
          if (
            !buyerWins &&
            !(await this.lifecycle.receive(tx, ids, "HeThong", now, [
              "DangHoanHang",
            ]))
          )
            this.conflict()

          await tx.lichSuXuLy.create({
            data: {
              idLichSuXuLy: nextId(),
              ...ids,
              idNhanVien: actorId,
              hanhDong: input.outcome,
              ghiChu: reason,
              thoiGian: time,
            },
          })
          const code = order.maDonHangRieng ?? ids.idDonHang.toString()
          const target = { kind: "case" as const, id: disputeId }
          await this.notifications.notify(
            {
              userId: order.donHang.idNguoiMua,
              type: "TranhChap",
              title: "Kết quả phân xử tranh chấp hoàn hàng",
              content: buyerWins
                ? `Sàn chấp nhận yêu cầu hoàn đơn ${code}; vui lòng gửi hàng trả trong 7 ngày. Lý do: ${reason}`
                : `Sàn từ chối yêu cầu hoàn đơn ${code}. Lý do: ${reason}`,
              target,
              sentAt: time,
            },
            tx
          )
          await this.notifications.notify(
            {
              userId: order.cuaHang.idNguoiBan,
              type: "TranhChap",
              title: "Kết quả phân xử tranh chấp hoàn hàng",
              content: buyerWins
                ? `Sàn phân xử người mua thắng với đơn ${code}; chờ người mua gửi hàng trả. Lý do: ${reason}`
                : `Sàn phân xử shop thắng với đơn ${code}; đơn chuyển Đã nhận và được giải ngân. Lý do: ${reason}`,
              target,
              storeId: ids.idCuaHang,
              sentAt: time,
            },
            tx
          )
          return {
            disputeId,
            status: "DaPhanQuyet" as const,
            outcome: input.outcome,
            reason,
            handlerId: actorId.toString(),
            decidedAt: time.toISOString(),
            returnStatus: buyerWins
              ? ("ChoGuiTra" as const)
              : ("TuChoi" as const),
            storeOrderStatus: buyerWins
              ? ("DangHoanHang" as const)
              : ("DaNhan" as const),
            buyerShipDeadlineAt: shipDeadline?.toISOString() ?? null,
          }
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      )
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2034"
      )
        this.conflict()
      throw error
    }
  }

  private conflict(): never {
    throw new ConflictException({
      code: "CONFLICT",
      message: "Tranh chấp đã phân xử hoặc vừa thay đổi; tải lại hồ sơ",
    })
  }
}
