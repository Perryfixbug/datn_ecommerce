import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common"
import { displayCode } from "../../common/public-code.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { VnpayConfigService } from "../shop-checkout/vnpay-config.service.js"
import type { VnpayAck } from "../shop-checkout/vnpay-payment.service.js"
import {
  buildVnpayUrl,
  vnpayParams,
  vnpayVerify,
} from "../shop-checkout/vnpay.js"
import { NotificationWriter } from "../shop-notifications/notification-writer.service.js"
import { VNPAY_PAYMENT_TTL_MS } from "../shop-orders/order-transitions.js"
import { newWallet } from "./wallet-row.js"
import { nextId, toSecond, vnd } from "../shop-orders/order-values.js"

// Nạp tiền Ví Anhà người mua qua VNPay sandbox. vnp_TxnRef là mã giao dịch (tiền tố NAP)
// để IPN dùng chung với thanh toán đơn hàng (vnp_TxnRef là ID đơn dạng số).

export const TOP_UP_PREFIX = "NAP"
export const MIN_TOP_UP = 10_000n
export const MAX_TOP_UP = 50_000_000n
// Phiên quá hạn thêm thời gian chờ IPN đến muộn rồi mới coi là thất bại.
const STALE_AFTER_MS = VNPAY_PAYMENT_TTL_MS + 15 * 60_000

/** vnp_TxnRef thuộc phiên nạp ví hay không. */
export function isTopUpRef(ref: unknown): ref is string {
  return typeof ref === "string" && ref.startsWith(TOP_UP_PREFIX)
}

@Injectable()
export class WalletTopUpService {
  constructor(
    private readonly db: PrismaService,
    private readonly config: VnpayConfigService,
    private readonly notifications: NotificationWriter
  ) {}

  /** Tạo giao dịch Nap DangXuLy và link VNPay; tạo ví nếu chưa có. */
  async create(
    buyerId: bigint,
    amountText: string,
    ipAddress: string,
    now = new Date()
  ) {
    const amount = BigInt(amountText)
    if (amount < MIN_TOP_UP || amount > MAX_TOP_UP)
      throw new BadRequestException({
        code: "VALIDATION_ERROR",
        message: "Số tiền nạp từ 10.000đ đến 50.000.000đ",
      })
    const config = this.config.get()
    if (!config)
      throw new ServiceUnavailableException({
        code: "PAYMENT_UNAVAILABLE",
        message: "Chưa cấu hình cổng thanh toán VNPay",
      })
    const at = toSecond(now)
    const wallet = await this.db.viDienTu.upsert({
      where: { idNguoiDung: buyerId },
      create: newWallet(buyerId, at),
      update: {},
      select: { trangThai: true },
    })
    if (wallet.trangThai === "BiKhoa")
      throw new ConflictException({
        code: "WALLET_LOCKED",
        message: "Ví đang bị khóa, không thể nạp tiền",
      })
    const id = nextId()
    const code = displayCode(TOP_UP_PREFIX, now)
    const expiresAt = toSecond(new Date(now.getTime() + VNPAY_PAYMENT_TTL_MS))
    await this.db.giaoDichVi.create({
      data: {
        idGiaoDich: id,
        maGiaoDich: code,
        idNguoiDung: buyerId,
        loai: "Nap",
        soTien: amount.toString(),
        trangThai: "DangXuLy",
        thoiGian: at,
        ghiChu: "Nạp tiền qua VNPay",
      },
    })
    return {
      transactionId: id.toString(),
      code,
      amount: amount.toString(),
      paymentUrl: buildVnpayUrl(config, {
        txnRef: code,
        amount,
        orderInfo: `Nap tien vi Anha ${code}`,
        ipAddress,
        createdAt: now,
        expiresAt,
      }),
      expiresAt: expiresAt.toISOString(),
    }
  }

  /** Phiên nạp quá hạn mà VNPay chưa báo kết quả thì chuyển ThatBai. */
  async expireStale(buyerId: bigint, now = new Date()) {
    await this.db.giaoDichVi.updateMany({
      where: {
        idNguoiDung: buyerId,
        loai: "Nap",
        trangThai: "DangXuLy",
        thoiGian: { lt: new Date(now.getTime() - STALE_AFTER_MS) },
      },
      data: {
        trangThai: "ThatBai",
        thoiGianHoanTat: toSecond(now),
        ghiChu: "Phiên nạp tiền đã hết hạn",
      },
    })
  }

  /** Tham số đã kiểm tra chữ ký; null khi thiếu cấu hình, sai kiểu hoặc sai chữ ký. */
  verified(query: Record<string, unknown>) {
    const config = this.config.get()
    const params = vnpayParams(query)
    if (!config || !params || !vnpayVerify(params, config.hashSecret))
      return null
    return params
  }

  /** Áp kết quả VNPay đã ký lên giao dịch nạp, idempotent; trả mã phản hồi kiểu IPN. */
  async apply(params: Record<string, string>, now: Date): Promise<VnpayAck> {
    const code = params.vnp_TxnRef
    if (!isTopUpRef(code)) return { RspCode: "01", Message: "Order not found" }
    return this.db.$transaction(async (tx): Promise<VnpayAck> => {
      const row = await tx.giaoDichVi.findUnique({
        where: { maGiaoDich: code },
        select: {
          idGiaoDich: true,
          idNguoiDung: true,
          loai: true,
          soTien: true,
          trangThai: true,
        },
      })
      if (!row || row.loai !== "Nap")
        return { RspCode: "01", Message: "Order not found" }
      if (params.vnp_Amount !== (vnd(row.soTien) * 100n).toString())
        return { RspCode: "04", Message: "Invalid amount" }
      if (row.trangThai !== "DangXuLy")
        return { RspCode: "02", Message: "Order already confirmed" }
      const at = toSecond(now)
      const success =
        params.vnp_ResponseCode === "00" &&
        (params.vnp_TransactionStatus ?? "00") === "00"
      const updated = await tx.giaoDichVi.updateMany({
        where: { idGiaoDich: row.idGiaoDich, trangThai: "DangXuLy" },
        data: {
          trangThai: success ? "ThanhCong" : "ThatBai",
          thoiGianHoanTat: at,
          maThamChieuNganHang: params.vnp_TransactionNo?.slice(0, 50) || null,
          ...(success ? {} : { ghiChu: "Nạp tiền qua VNPay không thành công" }),
        },
      })
      if (updated.count !== 1)
        return { RspCode: "02", Message: "Order already confirmed" }
      if (success) {
        // Tiền đã thu qua VNPay nên luôn ghi có, kể cả khi ví vừa bị khóa.
        await tx.viDienTu.update({
          where: { idNguoiDung: row.idNguoiDung },
          data: {
            soDu: { increment: row.soTien.toString() },
            version: { increment: 1 },
            updatedAt: at,
          },
        })
        await this.notifications.notify(
          {
            userId: row.idNguoiDung,
            type: "ThanhToan",
            title: "Nạp tiền thành công",
            content: `Ví Anhà được cộng ${vnd(row.soTien).toLocaleString("vi-VN")}đ. Mã giao dịch ${code}.`,
            target: { kind: "wallet", id: code },
            sentAt: at,
          },
          tx
        )
      }
      return { RspCode: "00", Message: "Confirm Success" }
    })
  }

  async ipn(query: Record<string, unknown>, now = new Date()) {
    try {
      const params = this.verified(query)
      if (!params) return { RspCode: "97", Message: "Invalid Checksum" }
      return await this.apply(params, now)
    } catch {
      return { RspCode: "99", Message: "Unknown error" } satisfies VnpayAck
    }
  }

  /** Return URL: áp kết quả đã ký (khi IPN chưa tới) rồi đọc trạng thái đã ghi nhận. */
  async verifyReturn(
    buyerId: bigint,
    query: Record<string, unknown>,
    now = new Date()
  ) {
    const params = this.verified(query)
    if (!params)
      throw new BadRequestException({
        code: "INVALID_SIGNATURE",
        message: "Chữ ký VNPay không hợp lệ",
      })
    const code = params.vnp_TxnRef
    if (!isTopUpRef(code) || params.vnp_ResponseCode === undefined)
      throw new BadRequestException({
        code: "VALIDATION_ERROR",
        message: "Thiếu tham số VNPay",
      })
    const owned = await this.db.giaoDichVi.findFirst({
      where: { maGiaoDich: code, idNguoiDung: buyerId, loai: "Nap" },
      select: { idGiaoDich: true },
    })
    if (!owned)
      throw new NotFoundException({
        code: "NOT_FOUND",
        message: "Không tìm thấy giao dịch nạp tiền",
      })
    await this.apply(params, now)
    const [row, wallet] = await Promise.all([
      this.db.giaoDichVi.findUniqueOrThrow({
        where: { idGiaoDich: owned.idGiaoDich },
        select: { soTien: true, trangThai: true },
      }),
      this.db.viDienTu.findUnique({
        where: { idNguoiDung: buyerId },
        select: { soDu: true },
      }),
    ])
    return {
      transactionId: owned.idGiaoDich.toString(),
      code,
      amount: vnd(row.soTien).toString(),
      status: row.trangThai as "DangXuLy" | "ThanhCong" | "ThatBai",
      available: vnd(wallet?.soDu).toString(),
      responseCode: params.vnp_ResponseCode,
    }
  }
}
