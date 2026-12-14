import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
} from "@nestjs/common"
import { createHash } from "node:crypto"
import type { z } from "zod"
import type { CheckoutOrdersPlaceBody } from "../../../../../packages/api-contract/src/generated/shop.js"
import { Prisma } from "../../../generated/prisma/client.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { OrderLifecycleService } from "../shop-orders/order-lifecycle.service.js"
import {
  DAY_MS,
  QUOTE_TTL_MS,
  VNPAY_PAYMENT_TTL_MS,
  addMs,
} from "../shop-orders/order-transitions.js"
import {
  displayCode,
  money,
  nextId,
  toSecond,
} from "../shop-orders/order-values.js"
import { allocateDiscount, tyLePhiSanKhiDat } from "./checkout-pricing.js"
import {
  CheckoutQuoteService,
  quoteFingerprint,
  type CheckoutQuote,
  type QuoteSession,
} from "./checkout-quote.service.js"
import { WalletFundsService } from "../shop-wallet/wallet-funds.service.js"
import { VnpayConfigService } from "./vnpay-config.service.js"
import { buildVnpayUrl } from "./vnpay.js"
import { isShippingUnavailable } from "../shipping/shipping-errors.js"

type Tx = Prisma.TransactionClient
export type PlaceOrderInput = z.infer<typeof CheckoutOrdersPlaceBody>
type Detail = { field: string; code: string; message: string }

export type OrderPlacement = {
  orderId: string
  orderCode: string
  storeOrders: {
    storeId: string
    storeName: string
    storeOrderCode: string
    status: "ChoXacNhan"
    subtotal: string
    shippingFee: string
    discount: string
    total: string
  }[]
  paymentMethod: "COD" | "QR" | "Vi"
  paymentStatus: "Cho" | "ThanhCong"
  total: string
  paymentUrl: string | null
  paymentExpiresAt: string | null
  placedAt: string
}

/** Xung đột phát hiện trong transaction đặt đơn; transaction rollback rồi trả 409. */
class PlacementConflict extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly details?: Detail[]
  ) {
    super(message)
  }
}

function quoteConflict(
  code: string,
  message: string,
  quote: CheckoutQuote | null,
  details?: Detail[]
): never {
  throw new ConflictException({
    error: { code, message, ...(details ? { details } : {}) },
    quote,
  })
}

function errorCode(error: HttpException) {
  const body = error.getResponse() as {
    error?: { code?: string; message?: string; details?: Detail[] }
  }
  return body.error
}

@Injectable()
export class OrderPlacementService {
  constructor(
    private readonly db: PrismaService,
    private readonly quotes: CheckoutQuoteService,
    private readonly lifecycle: OrderLifecycleService,
    private readonly vnpay: VnpayConfigService,
    private readonly walletFunds: WalletFundsService
  ) {}

  async place(
    buyerId: bigint,
    idempotencyKey: string,
    input: PlaceOrderInput,
    ipAddress: string,
    now = new Date()
  ): Promise<OrderPlacement> {
    const hash = createHash("sha256")
      .update(
        JSON.stringify({
          checkoutId: input.checkoutId,
          paymentMethod: input.paymentMethod,
          storeNotes: input.storeNotes ?? [],
        })
      )
      .digest("hex")
    const replayed = await this.replay(buyerId, idempotencyKey, hash, now)
    if (replayed) return replayed

    const session = await this.quotes.load(this.db, buyerId, input.checkoutId)
    if (session.idDonHang !== null)
      quoteConflict(
        "CHECKOUT_ALREADY_PLACED",
        "Báo giá đã được đặt bằng khóa khác",
        null
      )
    // Chưa chọn địa chỉ (chưa có phí giao) thì chưa đặt được: báo rõ cần địa chỉ.
    if (session.idDiaChi === null)
      throw new BadRequestException({
        code: "ADDRESS_REQUIRED",
        message: "Cần chọn địa chỉ giao trước khi đặt hàng",
      })
    if (!session.baoGia.methods.includes(input.paymentMethod))
      throw new BadRequestException({
        code: "VALIDATION_ERROR",
        message: "Phương thức thanh toán không có trong báo giá",
      })
    // Thanh toán bằng ví cần mã PIN (C-034); PIN không nằm trong khóa chống ghi trùng.
    if (input.paymentMethod === "Vi") {
      if (!input.walletPin)
        throw new BadRequestException({
          code: "VALIDATION_ERROR",
          message: "Cần nhập mã PIN Ví Anhà để thanh toán",
        })
      await this.walletFunds.requirePin(buyerId, input.walletPin, now)
    }
    const notes = new Map<string, string>()
    for (const note of input.storeNotes ?? []) {
      if (
        !session.baoGia.groups.some((group) => group.storeId === note.storeId)
      )
        throw new BadRequestException({
          code: "VALIDATION_ERROR",
          message: "storeNotes có gian hàng không thuộc báo giá",
        })
      if (note.note.trim()) notes.set(note.storeId, note.note.trim())
    }

    const fresh = await this.requote(session, now)
    if (!fresh)
      quoteConflict("OUT_OF_STOCK", "Sản phẩm không còn đủ hàng", null)
    // Báo giá chưa chọn địa chỉ (chưa có phí giao, tổng) thì chưa đặt được.
    if (!fresh.quote.address || fresh.quote.total === null) {
      await this.saveQuote(session, fresh, now)
      throw new BadRequestException({
        code: "ADDRESS_REQUIRED",
        message: "Cần chọn địa chỉ giao trước khi đặt hàng",
      })
    }
    const expired = now >= session.hetHanLuc
    const changed =
      quoteFingerprint(fresh.quote) !== quoteFingerprint(session.baoGia)
    if (
      expired ||
      changed ||
      !fresh.quote.methods.includes(input.paymentMethod)
    ) {
      await this.saveQuote(session, fresh, now)
      if (expired)
        quoteConflict("CHECKOUT_EXPIRED", "Báo giá đã hết hạn", fresh.quote)
      if (changed)
        quoteConflict(
          "QUOTE_CHANGED",
          "Giá, voucher hoặc phí giao đã thay đổi",
          fresh.quote
        )
      if (input.paymentMethod === "Vi")
        quoteConflict(
          fresh.wallet?.trangThai === "BiKhoa"
            ? "WALLET_LOCKED"
            : "WALLET_INSUFFICIENT",
          fresh.wallet?.trangThai === "BiKhoa"
            ? "Ví Anhà đang bị khóa"
            : "Số dư Ví Anhà không đủ",
          fresh.quote
        )
      quoteConflict(
        "QUOTE_CHANGED",
        "Phương thức thanh toán không còn khả dụng",
        fresh.quote
      )
    }

    try {
      return await this.db.$transaction((tx) =>
        this.write(tx, {
          buyerId,
          idempotencyKey,
          hash,
          session,
          quote: fresh.quote,
          method: input.paymentMethod,
          notes,
          ipAddress,
          now,
        })
      )
    } catch (error) {
      if (error instanceof PlacementConflict) {
        const again =
          error.code === "CHECKOUT_ALREADY_PLACED"
            ? null
            : await this.requote(session, now)
        if (again) await this.saveQuote(session, again, now)
        quoteConflict(
          error.code,
          error.message,
          again?.quote ?? null,
          error.details
        )
      }
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ["P2002", "P2034"].includes(error.code)
      ) {
        const replay = await this.replay(buyerId, idempotencyKey, hash, now)
        if (replay) return replay
        quoteConflict(
          "CHECKOUT_ALREADY_PLACED",
          "Báo giá vừa được đặt bởi yêu cầu khác",
          null
        )
      }
      throw error
    }
  }

  /** Kết quả cũ của cùng Idempotency-Key trong 24 giờ (R-21). */
  private async replay(buyerId: bigint, key: string, hash: string, now: Date) {
    const row = await this.db.khoaChongTrung.findUnique({
      where: { idNguoiMua_khoa: { idNguoiMua: buyerId, khoa: key } },
    })
    if (!row || row.hetHanLuc <= now) return null
    if (row.bamYeuCau !== hash)
      quoteConflict(
        "IDEMPOTENCY_KEY_REUSED",
        "Idempotency-Key đã dùng cho yêu cầu khác",
        null
      )
    if (row.trangThai !== "HoanTat" || !row.phanHoi) return null
    return row.phanHoi as OrderPlacement
  }

  /** Tính lại báo giá; null khi dòng hàng không còn bán hoặc vượt tồn. */
  private async requote(session: QuoteSession, now: Date) {
    try {
      return await this.quotes.build(
        this.db,
        session.idNguoiMua,
        session.idPhien,
        session.dongNguon,
        session.idDiaChi,
        session.voucherTheoCuaHang,
        now,
        this.quotes.fieldFor(session)
      )
    } catch (error) {
      // GHN không tính được phí: báo 503 để client thử lại, không coi là hết hàng.
      if (isShippingUnavailable(error)) throw error
      if (error instanceof HttpException) {
        const body = errorCode(error)
        if (
          error.getStatus() === 409 ||
          body?.details?.[0]?.field !== "addressId"
        )
          return null
      }
      throw error
    }
  }

  private saveQuote(
    session: QuoteSession,
    fresh: Awaited<ReturnType<CheckoutQuoteService["build"]>>,
    now: Date
  ) {
    return this.db.phienThanhToan.updateMany({
      where: { idPhien: session.idPhien, idDonHang: null },
      data: {
        baoGia: fresh.quote,
        voucherTheoCuaHang: fresh.vouchers,
        hetHanLuc: addMs(now, QUOTE_TTL_MS),
        updatedAt: now,
      },
    })
  }

  private async write(
    tx: Tx,
    input: {
      buyerId: bigint
      idempotencyKey: string
      hash: string
      session: QuoteSession
      quote: CheckoutQuote
      method: "COD" | "QR" | "Vi"
      notes: Map<string, string>
      ipAddress: string
      now: Date
    }
  ): Promise<OrderPlacement> {
    const { buyerId, session, quote, method, now } = input
    const placedAt = toSecond(now)
    await tx.khoaChongTrung.deleteMany({
      where: {
        idNguoiMua: buyerId,
        khoa: input.idempotencyKey,
        hetHanLuc: { lte: now },
      },
    })
    await tx.khoaChongTrung.create({
      data: {
        idNguoiMua: buyerId,
        khoa: input.idempotencyKey,
        bamYeuCau: input.hash,
        trangThai: "DangXuLy",
        createdAt: now,
        // Khóa chống đặt trùng lưu 24 giờ (R-21).
        hetHanLuc: addMs(now, DAY_MS),
      },
    })

    // Đã chặn ở place() khi báo giá chưa có địa chỉ; kiểm tra lại cho an toàn.
    if (session.idDiaChi === null)
      throw new Error("Phiên thiếu địa chỉ khi đặt đơn")
    const address = await tx.diaChi.findFirst({
      where: { idDiaChi: session.idDiaChi, idNguoiMua: buyerId },
    })
    if (!address)
      throw new PlacementConflict(
        "QUOTE_CHANGED",
        "Địa chỉ giao không còn tồn tại"
      )

    // Đã chặn ở place() khi báo giá chưa có địa chỉ; kiểm tra lại cho an toàn.
    if (quote.total === null)
      throw new Error("Báo giá thiếu phí giao khi đặt đơn")
    const idDonHang = nextId()
    const orderCode = displayCode("DH", now)
    const total = BigInt(quote.total)
    const paymentExpiresAt =
      method === "QR" ? toSecond(addMs(now, VNPAY_PAYMENT_TTL_MS)) : null
    await tx.donHang.create({
      data: {
        idDonHang,
        maDonHang: orderCode,
        idNguoiMua: buyerId,
        thoiGianDat: placedAt,
        tenNguoiNhan: address.nguoiNhan,
        soDienThoaiNhan: address.soDienThoai.slice(0, 10),
        tinh: address.tinh,
        xa: address.xa,
        diaChiChiTiet: address.diaChiChiTiet,
        phuongThuc: method,
        soTien: total.toString(),
        trangThai: method === "Vi" ? "ThanhCong" : "Cho",
        hanThanhToan: paymentExpiresAt,
        thoiGianThanhCong: method === "Vi" ? placedAt : null,
        createdAt: placedAt,
        updatedAt: placedAt,
      },
    })
    const claimed = await tx.phienThanhToan.updateMany({
      where: { idPhien: session.idPhien, idNguoiMua: buyerId, idDonHang: null },
      data: { idDonHang, updatedAt: now },
    })
    if (claimed.count !== 1)
      throw new PlacementConflict(
        "CHECKOUT_ALREADY_PLACED",
        "Báo giá đã được đặt bằng khóa khác"
      )

    const storeOrders: OrderPlacement["storeOrders"] = []
    for (const group of quote.groups) {
      const groupShipping = group.shippingFee
      const groupTotal = group.total
      if (groupShipping === null || groupTotal === null)
        throw new Error("Nhóm thiếu phí giao khi đặt đơn")
      const idCuaHang = BigInt(group.storeId)
      const key = { idDonHang, idCuaHang }
      const storeOrderCode = displayCode("DS", now)
      const voucherId = group.voucher ? BigInt(group.voucher.voucherId) : null
      await tx.donHangRieng.create({
        data: {
          ...key,
          maDonHangRieng: storeOrderCode,
          idVoucher: voucherId,
          trangThaiDon: "ChoXacNhan",
          phiVanChuyen: groupShipping,
          tyLeHoaHong: tyLePhiSanKhiDat(),
          ghiChu: input.notes.get(group.storeId) ?? null,
          createdAt: placedAt,
          updatedAt: placedAt,
        },
      })
      const shares = allocateDiscount(
        group.items.map((item) => BigInt(item.lineTotal)),
        BigInt(group.discount)
      )
      for (const [index, item] of group.items.entries()) {
        const variant = BigInt(item.variantId)
        const decremented = await tx.bienThe.updateMany({
          where: {
            idBienThe: variant,
            deletedAt: null,
            tonKho: { gte: item.quantity },
          },
          data: {
            tonKho: { decrement: item.quantity },
            version: { increment: 1 },
          },
        })
        if (decremented.count !== 1) {
          const position = session.dongNguon.findIndex(
            (line) => line.variantId === item.variantId
          )
          throw new PlacementConflict(
            "OUT_OF_STOCK",
            "Sản phẩm không còn đủ hàng",
            [
              {
                field: this.quotes.fieldFor(session)(Math.max(position, 0)),
                code: "OUT_OF_STOCK",
                message: "Số lượng vượt tồn kho",
              },
            ]
          )
        }
        await tx.chiTietDonHang.create({
          data: {
            ...key,
            idBienThe: variant,
            tenSanPham: item.productName,
            tenBienThe: item.variantName,
            soLuong: item.quantity,
            donGia: item.unitPrice,
            giamGiaPhanBo: (shares[index] ?? 0n).toString(),
            createdAt: placedAt,
          },
        })
      }
      if (voucherId !== null) await this.useVoucher(tx, buyerId, key, voucherId)
      await this.lifecycle.addEvent(tx, key, "DatHang", "NguoiMua", now, {
        sellerVisible: method !== "QR",
      })
      if (method === "Vi")
        await this.lifecycle.addEvent(tx, key, "ThanhToan", "NguoiMua", now, {
          description: "Thanh toán bằng Ví Anhà",
        })
      if (method !== "QR")
        await this.lifecycle.notifySeller(
          tx,
          key,
          "Đơn hàng mới",
          `Đơn ${storeOrderCode} đang chờ xác nhận`,
          now
        )
      storeOrders.push({
        storeId: group.storeId,
        storeName: group.storeName,
        storeOrderCode,
        status: "ChoXacNhan",
        subtotal: group.subtotal,
        shippingFee: groupShipping,
        discount: group.discount,
        total: groupTotal,
      })
    }

    if (method === "Vi")
      await this.debitWallet(tx, buyerId, idDonHang, total, placedAt)
    if (session.nguon === "GioHang")
      await tx.chiTietGioHang.deleteMany({
        where: {
          idNguoiMua: buyerId,
          idBienThe: {
            in: session.dongNguon.map((line) => BigInt(line.variantId)),
          },
        },
      })

    const config = method === "QR" ? this.vnpay.get() : null
    if (method === "QR" && !config)
      throw new PlacementConflict("QUOTE_CHANGED", "VNPay chưa được cấu hình")
    const response: OrderPlacement = {
      orderId: idDonHang.toString(),
      orderCode,
      storeOrders,
      paymentMethod: method,
      paymentStatus: method === "Vi" ? "ThanhCong" : "Cho",
      total: money(total),
      paymentUrl:
        config && paymentExpiresAt
          ? buildVnpayUrl(config, {
              txnRef: idDonHang.toString(),
              amount: total,
              orderInfo: `Thanh toan don hang ${orderCode}`,
              ipAddress: input.ipAddress,
              createdAt: placedAt,
              expiresAt: paymentExpiresAt,
            })
          : null,
      paymentExpiresAt: paymentExpiresAt?.toISOString() ?? null,
      placedAt: placedAt.toISOString(),
    }
    await tx.khoaChongTrung.update({
      where: {
        idNguoiMua_khoa: { idNguoiMua: buyerId, khoa: input.idempotencyKey },
      },
      data: {
        trangThai: "HoanTat",
        maHttp: 201,
        phanHoi: response,
        idDonHang,
      },
    })
    return response
  }

  /** Ghi lượt voucher; khóa dòng voucher để kiểm tra tổng lượt không vượt khi đặt đồng thời. */
  private async useVoucher(
    tx: Tx,
    buyerId: bigint,
    key: { idDonHang: bigint; idCuaHang: bigint },
    idVoucher: bigint
  ) {
    const locked = await tx.voucher.updateMany({
      where: { idVoucher, idCuaHang: key.idCuaHang },
      data: { updatedAt: new Date() },
    })
    const voucher = await tx.voucher.findFirst({
      where: { idVoucher, idCuaHang: key.idCuaHang },
      select: { soLuong: true },
    })
    const mine = await tx.luotDungVoucher.findUnique({
      where: { idVoucher_idNguoiMua: { idVoucher, idNguoiMua: buyerId } },
      select: { idVoucher: true },
    })
    const used = await tx.luotDungVoucher.count({ where: { idVoucher } })
    if (locked.count !== 1 || !voucher || mine || used >= voucher.soLuong)
      throw new PlacementConflict(
        "QUOTE_CHANGED",
        "Voucher không còn áp dụng được"
      )
    await tx.luotDungVoucher.create({
      data: {
        idVoucher,
        idCuaHang: key.idCuaHang,
        idNguoiMua: buyerId,
        idDonHang: key.idDonHang,
      },
    })
  }

  /** Ghi nợ toàn bộ checkout vào Ví Anhà một lần (C-034, R-09). */
  private async debitWallet(
    tx: Tx,
    buyerId: bigint,
    idDonHang: bigint,
    total: bigint,
    at: Date
  ) {
    if (total <= 0n) return
    const debited = await tx.viDienTu.updateMany({
      where: {
        idNguoiDung: buyerId,
        trangThai: "HoatDong",
        soDu: { gte: total.toString() },
      },
      data: {
        soDu: { decrement: total.toString() },
        version: { increment: 1 },
        updatedAt: at,
      },
    })
    if (debited.count !== 1) {
      const wallet = await tx.viDienTu.findUnique({
        where: { idNguoiDung: buyerId },
        select: { trangThai: true },
      })
      throw new PlacementConflict(
        wallet?.trangThai === "BiKhoa"
          ? "WALLET_LOCKED"
          : "WALLET_INSUFFICIENT",
        wallet?.trangThai === "BiKhoa"
          ? "Ví Anhà đang bị khóa"
          : "Số dư Ví Anhà không đủ"
      )
    }
    await tx.giaoDichVi.create({
      data: {
        idGiaoDich: nextId(),
        idNguoiDung: buyerId,
        idDonHang,
        loai: "ThanhToan",
        soTien: total.toString(),
        trangThai: "ThanhCong",
        thoiGian: at,
        thoiGianHoanTat: at,
        ghiChu: "Thanh toán đơn hàng bằng Ví Anhà",
      },
    })
  }
}
