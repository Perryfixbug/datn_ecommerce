import {
  BadRequestException,
  ConflictException,
  Injectable,
} from "@nestjs/common"
import { randomBytes } from "node:crypto"
import type { z } from "zod"
import type {
  BuyerWalletSetPinBody,
  BuyerWalletWithdrawBody,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { displayCode } from "../../common/public-code.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { PasswordService } from "../auth/password.service.js"
import { NotificationWriter } from "../shop-notifications/notification-writer.service.js"
import { newWallet } from "./wallet-row.js"
import { iso, nextId, toSecond, vnd } from "../shop-orders/order-values.js"

export type PinInput = z.infer<typeof BuyerWalletSetPinBody>
export type WithdrawalInput = z.infer<typeof BuyerWalletWithdrawBody>

// Mã PIN và rút tiền dùng chung cho ví người mua và người bán (một ví mỗi tài khoản).
// Rút tiền là giả lập: trừ số dư và ghi giao dịch ThanhCong ngay, không chuyển tiền thật.

export const MIN_WITHDRAWAL = 10_000n
const MAX_PIN_ATTEMPTS = 5
const PIN_LOCK_MS = 30 * 60_000

type PayoutRow = {
  nganHangNhan: string | null
  soTaiKhoanNhan: string | null
  tenChuTaiKhoanNhan: string | null
  noiDungChuyenKhoan: string | null
  maThamChieuNganHang: string | null
}

/** Thông tin chuyển khoản hiển thị; số tài khoản chỉ giữ 4 số cuối. */
export function payoutInfo(row: PayoutRow) {
  if (!row.nganHangNhan || !row.soTaiKhoanNhan) return null
  return {
    bankName: row.nganHangNhan,
    accountLast4: row.soTaiKhoanNhan.slice(-4),
    accountName: row.tenChuTaiKhoanNhan ?? "",
    transferNote: row.noiDungChuyenKhoan,
    reference: row.maThamChieuNganHang,
  }
}

function conflict(code: string, message: string): never {
  throw new ConflictException({ code, message })
}

/** Chuẩn hóa tên chủ tài khoản: gộp khoảng trắng, chữ in hoa. */
function accountName(value: string) {
  return value.trim().replace(/\s+/g, " ").toLocaleUpperCase("vi-VN")
}

@Injectable()
export class WalletFundsService {
  constructor(
    private readonly db: PrismaService,
    private readonly passwords: PasswordService,
    private readonly notifications: NotificationWriter
  ) {}

  /** Trạng thái PIN và tài khoản nhận lần rút gần nhất để điền sẵn form. */
  async pinState(userId: bigint, now = new Date()) {
    const [wallet, last] = await Promise.all([
      this.db.viDienTu.findUnique({
        where: { idNguoiDung: userId },
        select: { maPinHash: true, khoaTamDen: true },
      }),
      this.db.giaoDichVi.findFirst({
        where: { idNguoiDung: userId, loai: "Rut" },
        orderBy: [{ thoiGian: "desc" }, { idGiaoDich: "desc" }],
        select: {
          nganHangNhan: true,
          soTaiKhoanNhan: true,
          tenChuTaiKhoanNhan: true,
        },
      }),
    ])
    const lockedUntil =
      wallet?.khoaTamDen && wallet.khoaTamDen > now ? wallet.khoaTamDen : null
    return {
      pinSet: Boolean(wallet?.maPinHash),
      pinLockedUntil: iso(lockedUntil),
      lastPayout:
        last?.nganHangNhan && last.soTaiKhoanNhan
          ? {
              bankName: last.nganHangNhan,
              accountNumber: last.soTaiKhoanNhan,
              accountName: last.tenChuTaiKhoanNhan ?? "",
            }
          : null,
    }
  }

  /**
   * Kiểm tra PIN; sai thì tăng bộ đếm (được ghi dù yêu cầu thất bại), đủ 5 lần thì khóa
   * thao tác cần PIN 30 phút. Đúng thì đặt lại bộ đếm.
   */
  private async verifyPin(
    userId: bigint,
    wallet: { maPinHash: string | null; khoaTamDen: Date | null },
    pin: string,
    now: Date
  ) {
    if (!wallet.maPinHash)
      conflict("WALLET_PIN_REQUIRED", "Vui lòng đặt mã PIN ví trước")
    if (wallet.khoaTamDen && wallet.khoaTamDen > now)
      conflict(
        "WALLET_PIN_LOCKED",
        "Nhập sai mã PIN quá 5 lần, ví tạm khóa 30 phút"
      )
    if (await this.passwords.verify(pin, wallet.maPinHash)) {
      await this.db.viDienTu.updateMany({
        where: { idNguoiDung: userId },
        data: { soLanNhapSaiPin: 0, khoaTamDen: null },
      })
      return
    }
    await this.db.viDienTu.updateMany({
      where: { idNguoiDung: userId },
      data: { soLanNhapSaiPin: { increment: 1 } },
    })
    const fresh = await this.db.viDienTu.findUnique({
      where: { idNguoiDung: userId },
      select: { soLanNhapSaiPin: true },
    })
    const failed = fresh?.soLanNhapSaiPin ?? MAX_PIN_ATTEMPTS
    if (failed >= MAX_PIN_ATTEMPTS) {
      await this.db.viDienTu.updateMany({
        where: { idNguoiDung: userId },
        data: {
          soLanNhapSaiPin: 0,
          khoaTamDen: toSecond(new Date(now.getTime() + PIN_LOCK_MS)),
        },
      })
      conflict(
        "WALLET_PIN_LOCKED",
        "Nhập sai mã PIN quá 5 lần, ví tạm khóa 30 phút"
      )
    }
    throw new BadRequestException({
      code: "WALLET_PIN_INVALID",
      message: `Mã PIN không đúng, còn ${MAX_PIN_ATTEMPTS - failed} lần thử`,
    })
  }

  /**
   * Xác thực PIN cho thao tác chi tiền (rút tiền, thanh toán đơn bằng ví): ví phải có
   * PIN và đang hoạt động; sai PIN được tính vào số lần sai.
   */
  async requirePin(userId: bigint, pin: string, now = new Date()) {
    const wallet = await this.db.viDienTu.findUnique({
      where: { idNguoiDung: userId },
      select: { maPinHash: true, khoaTamDen: true, trangThai: true },
    })
    if (!wallet?.maPinHash)
      conflict("WALLET_PIN_REQUIRED", "Vui lòng đặt mã PIN ví trước")
    if (wallet.trangThai === "BiKhoa")
      conflict("WALLET_LOCKED", "Ví đang bị khóa")
    await this.verifyPin(userId, wallet, pin, now)
  }

  /** Đặt PIN lần đầu hoặc đổi PIN (cần PIN hiện tại). Tạo ví nếu chưa có. */
  async setPin(userId: bigint, input: PinInput, now = new Date()) {
    const at = toSecond(now)
    const wallet = await this.db.viDienTu.upsert({
      where: { idNguoiDung: userId },
      create: newWallet(userId, at),
      update: {},
      select: { maPinHash: true, khoaTamDen: true, trangThai: true },
    })
    if (wallet.trangThai === "BiKhoa")
      conflict("WALLET_LOCKED", "Ví đang bị khóa")
    if (wallet.maPinHash) {
      if (!input.currentPin)
        throw new BadRequestException({
          code: "VALIDATION_ERROR",
          message: "Cần nhập mã PIN hiện tại để đổi mã PIN",
        })
      await this.verifyPin(userId, wallet, input.currentPin, now)
    }
    await this.db.viDienTu.updateMany({
      where: { idNguoiDung: userId },
      data: {
        maPinHash: await this.passwords.hash(input.pin),
        soLanNhapSaiPin: 0,
        khoaTamDen: null,
        updatedAt: at,
      },
    })
  }

  /** Rút tiền giả lập: xác thực PIN, trừ số dư và ghi giao dịch Rut ThanhCong. */
  async withdraw(userId: bigint, input: WithdrawalInput, now = new Date()) {
    const amount = BigInt(input.amount)
    if (amount < MIN_WITHDRAWAL)
      throw new BadRequestException({
        code: "VALIDATION_ERROR",
        message: "Số tiền rút tối thiểu là 10.000đ",
      })
    await this.requirePin(userId, input.pin, now)

    const at = toSecond(now)
    const id = nextId()
    const code = displayCode("RUT", now)
    const reference = `SIM${randomBytes(6).toString("hex").toUpperCase()}`
    const name = accountName(input.accountName)
    return this.db.$transaction(async (tx) => {
      const debited = await tx.viDienTu.updateMany({
        where: {
          idNguoiDung: userId,
          trangThai: "HoatDong",
          soDu: { gte: amount.toString() },
        },
        data: {
          soDu: { decrement: amount.toString() },
          version: { increment: 1 },
          updatedAt: at,
        },
      })
      if (debited.count !== 1)
        conflict("WALLET_INSUFFICIENT", "Số dư ví không đủ để rút")
      const row = await tx.giaoDichVi.create({
        data: {
          idGiaoDich: id,
          maGiaoDich: code,
          idNguoiDung: userId,
          loai: "Rut",
          soTien: amount.toString(),
          trangThai: "ThanhCong",
          thoiGian: at,
          thoiGianHoanTat: at,
          ghiChu: "Rút tiền về ngân hàng (giả lập)",
          nganHangNhan: input.bankName.trim(),
          soTaiKhoanNhan: input.accountNumber,
          tenChuTaiKhoanNhan: name,
          noiDungChuyenKhoan: `ANHA ${code}`,
          maThamChieuNganHang: reference,
        },
      })
      const balance = await tx.viDienTu.findUniqueOrThrow({
        where: { idNguoiDung: userId },
        select: { soDu: true },
      })
      await this.notifications.notify(
        {
          userId,
          type: "ThanhToan",
          title: "Rút tiền thành công",
          content: `Đã rút ${amount.toLocaleString("vi-VN")}đ về ${input.bankName.trim()} (•••• ${input.accountNumber.slice(-4)}). Mã giao dịch ${code}.`,
          target: { kind: "wallet", id: code },
          sentAt: at,
        },
        tx
      )
      return {
        transactionId: id.toString(),
        code,
        amount: amount.toString(),
        status: "ThanhCong" as const,
        createdAt: at.toISOString(),
        completedAt: at.toISOString(),
        available: vnd(balance.soDu).toString(),
        payout: payoutInfo(row)!,
      }
    })
  }
}
