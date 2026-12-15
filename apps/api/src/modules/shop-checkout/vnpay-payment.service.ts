import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { OrderLifecycleService } from "../shop-orders/order-lifecycle.service.js"
import { toSecond, vnd } from "../shop-orders/order-values.js"
import { VnpayConfigService } from "./vnpay-config.service.js"
import { buildVnpayUrl, vnpayParams, vnpayVerify } from "./vnpay.js"

export type VnpayAck = {
  RspCode: "00" | "01" | "02" | "04" | "97" | "99"
  Message: string
}

const ID_PATTERN = /^[1-9][0-9]{0,18}$/
const MAX_ID = 9223372036854775807n

function orderIdOf(params: Record<string, string>) {
  const ref = params.vnp_TxnRef
  if (!ref || !ID_PATTERN.test(ref) || BigInt(ref) > MAX_ID) return null
  return BigInt(ref)
}

/** Ghi nhận kết quả VNPay idempotent theo vnp_TxnRef = orderId (C-035, R-16, R-20). */
@Injectable()
export class VnpayPaymentService {
  constructor(
    private readonly db: PrismaService,
    private readonly lifecycle: OrderLifecycleService,
    private readonly config: VnpayConfigService
  ) {}

  /** Tham số đã kiểm tra chữ ký; null khi thiếu cấu hình, sai kiểu hoặc sai chữ ký. */
  private verified(query: Record<string, unknown>) {
    const config = this.config.get()
    const params = vnpayParams(query)
    if (!config || !params || !vnpayVerify(params, config.hashSecret))
      return null
    return params
  }

  /** Áp kết quả thanh toán đã ký lên đơn chính; trả mã phản hồi theo định dạng IPN. */
  private async apply(
    params: Record<string, string>,
    now: Date
  ): Promise<VnpayAck> {
    const idDonHang = orderIdOf(params)
    if (!idDonHang) return { RspCode: "01", Message: "Order not found" }
    return this.db.$transaction(async (tx): Promise<VnpayAck> => {
      const order = await tx.donHang.findUnique({
        where: { idDonHang },
        select: {
          phuongThuc: true,
          trangThai: true,
          soTien: true,
          danhSachDonHangRieng: {
            select: { idCuaHang: true, maDonHangRieng: true },
          },
        },
      })
      if (!order || order.phuongThuc !== "QR")
        return { RspCode: "01", Message: "Order not found" }
      if (params.vnp_Amount !== (vnd(order.soTien) * 100n).toString())
        return { RspCode: "04", Message: "Invalid amount" }
      if (order.trangThai !== "Cho")
        return { RspCode: "02", Message: "Order already confirmed" }
      const success =
        params.vnp_ResponseCode === "00" &&
        (params.vnp_TransactionStatus ?? "00") === "00"
      if (!success) {
        await this.lifecycle.failVnpayOrder(
          tx,
          idDonHang,
          "ThatBai",
          now,
          "Thanh toán VNPay thất bại"
        )
        return { RspCode: "00", Message: "Confirm Success" }
      }
      const paid = await tx.donHang.updateMany({
        where: { idDonHang, phuongThuc: "QR", trangThai: "Cho" },
        data: {
          trangThai: "ThanhCong",
          thoiGianThanhCong: toSecond(now),
          maDoiSoat: params.vnp_TransactionNo?.slice(0, 30) || null,
          updatedAt: toSecond(now),
        },
      })
      if (paid.count !== 1)
        return { RspCode: "02", Message: "Order already confirmed" }
      for (const store of order.danhSachDonHangRieng) {
        const key = { idDonHang, idCuaHang: store.idCuaHang }
        await this.lifecycle.addEvent(tx, key, "ThanhToan", "HeThong", now, {
          description: "Thanh toán VNPay thành công",
        })
        await this.lifecycle.notifySeller(
          tx,
          key,
          "Đơn hàng mới",
          `Đơn ${store.maDonHangRieng ?? idDonHang} đang chờ xác nhận`,
          now
        )
      }
      return { RspCode: "00", Message: "Confirm Success" }
    })
  }

  /** Đơn chính VNPay của người mua; 404 khi không thuộc người mua hoặc không phải VNPay. */
  private async ownedQrOrder(buyerId: bigint, idDonHang: bigint) {
    const order = await this.db.donHang.findFirst({
      where: { idDonHang, idNguoiMua: buyerId, phuongThuc: "QR" },
      select: {
        trangThai: true,
        hanThanhToan: true,
        soTien: true,
        maDonHang: true,
      },
    })
    if (!order)
      throw new NotFoundException({
        code: "NOT_FOUND",
        message: "Không tìm thấy đơn hàng",
      })
    return order
  }

  /**
   * Tạo lại link VNPay cho đơn đang chờ thanh toán và còn hạn (người mua quay lại từ VNPay).
   * Giữ nguyên vnp_TxnRef = orderId và hạn thanh toán; quá hạn thì hủy đơn theo R-20.
   */
  async resume(
    buyerId: bigint,
    idDonHang: bigint,
    ipAddress: string,
    now = new Date()
  ) {
    const order = await this.ownedQrOrder(buyerId, idDonHang)
    if (order.trangThai !== "Cho" || !order.hanThanhToan)
      throw new ConflictException({
        code: "PAYMENT_NOT_PENDING",
        message: "Đơn hàng không còn chờ thanh toán",
      })
    if (order.hanThanhToan <= now) {
      const expiresAt = order.hanThanhToan
      await this.db.$transaction((tx) =>
        this.lifecycle.failVnpayOrder(
          tx,
          idDonHang,
          "Huy",
          expiresAt,
          "Quá hạn thanh toán VNPay"
        )
      )
      throw new ConflictException({
        code: "PAYMENT_EXPIRED",
        message:
          "Đơn hàng đã quá hạn thanh toán, sản phẩm đã được đưa về giỏ hàng",
      })
    }
    const config = this.config.get()
    if (!config)
      throw new ServiceUnavailableException({
        code: "PAYMENT_UNAVAILABLE",
        message: "VNPay chưa được cấu hình",
      })
    const orderCode = order.maDonHang ?? idDonHang.toString()
    return {
      paymentUrl: buildVnpayUrl(config, {
        txnRef: idDonHang.toString(),
        amount: vnd(order.soTien),
        orderInfo: `Thanh toan don hang ${orderCode}`,
        ipAddress,
        createdAt: now,
        expiresAt: order.hanThanhToan,
      }),
      paymentExpiresAt: order.hanThanhToan.toISOString(),
    }
  }

  /** Người mua tự hủy đơn VNPay đang chờ: trả tồn, gỡ voucher, đưa hàng về giỏ (R-20). */
  async cancel(buyerId: bigint, idDonHang: bigint, now = new Date()) {
    const order = await this.ownedQrOrder(buyerId, idDonHang)
    if (order.trangThai === "Huy") return
    if (order.trangThai !== "Cho")
      throw new ConflictException({
        code: "PAYMENT_NOT_PENDING",
        message: "Đơn hàng không còn chờ thanh toán",
      })
    const done = await this.db.$transaction((tx) =>
      this.lifecycle.failVnpayOrder(
        tx,
        idDonHang,
        "Huy",
        now,
        "Người mua hủy thanh toán VNPay",
        "NguoiMua"
      )
    )
    if (!done)
      throw new ConflictException({
        code: "PAYMENT_NOT_PENDING",
        message: "Đơn hàng vừa thay đổi trạng thái",
      })
  }

  async ipn(
    query: Record<string, unknown>,
    now = new Date()
  ): Promise<VnpayAck> {
    try {
      const params = this.verified(query)
      if (!params) return { RspCode: "97", Message: "Invalid Checksum" }
      return await this.apply(params, now)
    } catch {
      return { RspCode: "99", Message: "Unknown error" }
    }
  }

  /**
   * Return URL chỉ để hiển thị. Tham số do VNPay ký nên được áp bằng cùng logic idempotent
   * của IPN khi IPN chưa tới (môi trường local); sau đó đọc trạng thái đã ghi nhận.
   */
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
    const idDonHang = orderIdOf(params)
    if (!idDonHang || params.vnp_ResponseCode === undefined)
      throw new BadRequestException({
        code: "VALIDATION_ERROR",
        message: "Thiếu tham số VNPay",
      })
    const owned = await this.db.donHang.findFirst({
      where: { idDonHang, idNguoiMua: buyerId, phuongThuc: "QR" },
      select: { idDonHang: true },
    })
    if (!owned)
      throw new NotFoundException({
        code: "NOT_FOUND",
        message: "Không tìm thấy đơn hàng",
      })
    await this.apply(params, now)
    await this.db.$transaction(async (tx) => {
      const order = await tx.donHang.findUnique({
        where: { idDonHang },
        select: { trangThai: true, hanThanhToan: true },
      })
      if (
        order?.trangThai === "Cho" &&
        order.hanThanhToan &&
        order.hanThanhToan <= now
      )
        await this.lifecycle.failVnpayOrder(
          tx,
          idDonHang,
          "Huy",
          order.hanThanhToan,
          "Quá hạn thanh toán VNPay"
        )
    })
    const order = await this.db.donHang.findUniqueOrThrow({
      where: { idDonHang },
      select: { maDonHang: true, trangThai: true, soTien: true },
    })
    return {
      orderId: idDonHang.toString(),
      orderCode: order.maDonHang ?? idDonHang.toString(),
      paymentStatus: order.trangThai as "Cho" | "ThanhCong" | "ThatBai" | "Huy",
      total: vnd(order.soTien).toString(),
      responseCode: params.vnp_ResponseCode,
    }
  }
}
