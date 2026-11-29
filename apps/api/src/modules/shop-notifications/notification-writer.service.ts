import { Injectable } from "@nestjs/common"
import { randomBytes } from "node:crypto"
import type { Prisma } from "../../../generated/prisma/client.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"

export type NotificationType =
  | "DonHang"
  | "ThanhToan"
  | "HoanTien"
  | "TranhChap"
  | "TinNhan"
  | "HeThong"

export type NotificationTargetKind =
  | "order"
  | "return"
  | "review"
  | "conversation"
  | "case"
  | "wallet"
  | "product"
  | "store"

export type NewNotification = {
  userId: bigint
  type: NotificationType
  title: string
  content: string
  // Đích điều hướng; quyền xem được kiểm tra lại khi đọc chi tiết (R-06).
  target?: { kind: NotificationTargetKind; id: string } | null
  // Gian hàng liên quan với thông báo người bán (S-038); null với thông báo cấp tài khoản.
  storeId?: bigint | null
  sentAt?: Date
}

const newId = () => randomBytes(8).readBigUInt64BE() & 0x7fffffffffffffffn || 1n

/**
 * Provider dùng chung để module khác tạo thông báo. Truyền `tx` để ghi cùng giao
 * dịch nghiệp vụ, tránh thông báo cho thao tác đã bị hoàn tác.
 */
@Injectable()
export class NotificationWriter {
  constructor(private readonly db: PrismaService) {}

  async notify(
    input: NewNotification,
    tx: Prisma.TransactionClient = this.db
  ): Promise<bigint> {
    const id = newId()
    await tx.thongBao.create({
      data: {
        idThongBao: id,
        idNguoiDung: input.userId,
        loai: input.type,
        tieuDe: input.title.slice(0, 200),
        noiDung: input.content,
        daDoc: false,
        thoiGianGui: input.sentAt ?? new Date(),
        doiTuongLienQuan: input.target?.id ?? null,
        loaiDoiTuong: input.target?.kind ?? null,
        idCuaHang: input.storeId ?? null,
      },
    })
    return id
  }
}
