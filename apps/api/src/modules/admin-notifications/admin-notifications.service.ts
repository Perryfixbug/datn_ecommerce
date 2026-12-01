import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import type { z } from "zod"
import {
  NotificationsListNotificationsQueryParams,
  NotificationsListNotificationsResponse,
  NotificationsGetNotificationResponse,
  NotificationsMarkAllReadResponse,
} from "../../../../../packages/api-contract/src/generated/admin.js"
import { Prisma } from "../../../generated/prisma/client.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"

export type NotificationQuery = z.infer<
  typeof NotificationsListNotificationsQueryParams
>
type Row = {
  idThongBao: bigint
  loai: string
  tieuDe: string
  noiDung: string
  daDoc: boolean
  thoiGianGui: Date
  doiTuongLienQuan: string | null
  loaiDoiTuong: string | null
}

const ID = /^[1-9][0-9]{0,18}$/

/** Đích điều hướng client hỗ trợ: hồ sơ cửa hàng chờ duyệt mở trang duyệt theo ID. */
function target(row: Row) {
  const id = row.doiTuongLienQuan
  return row.loaiDoiTuong === "store" && id && ID.test(id)
    ? { kind: "store" as const, id }
    : null
}

function item(row: Row) {
  return {
    id: row.idThongBao.toString(),
    type: row.loai,
    title: row.tieuDe,
    content: row.noiDung,
    read: row.daDoc,
    sentAt: row.thoiGianGui.toISOString(),
    relatedObject: row.doiTuongLienQuan,
    target: target(row),
  }
}

@Injectable()
export class AdminNotificationsService {
  constructor(private readonly db: PrismaService) {}

  async list(
    userId: bigint,
    query: NotificationQuery
  ): Promise<z.infer<typeof NotificationsListNotificationsResponse>> {
    let cursor: { at: Date; id: bigint } | null = null
    if (query.cursor) {
      const [at, rawId] = query.cursor.split("|")
      cursor = { at: new Date(at!), id: BigInt(rawId!) }
      if (Number.isNaN(cursor.at.getTime()) || cursor.id > 9223372036854775807n)
        throw new BadRequestException({
          code: "VALIDATION_ERROR",
          message: "Cursor không hợp lệ",
        })
    }
    const where: Prisma.ThongBaoWhereInput = {
      idNguoiDung: userId,
      daDoc: query.read,
      OR: cursor
        ? [
            { thoiGianGui: { lt: cursor.at } },
            { thoiGianGui: cursor.at, idThongBao: { lt: cursor.id } },
          ]
        : undefined,
    }
    return this.db.$transaction(
      async (tx) => {
        const [rows, unreadCount] = await Promise.all([
          tx.thongBao.findMany({
            where,
            orderBy: [{ thoiGianGui: "desc" }, { idThongBao: "desc" }],
            take: query.limit + 1,
            select: {
              idThongBao: true,
              loai: true,
              tieuDe: true,
              noiDung: true,
              daDoc: true,
              thoiGianGui: true,
              doiTuongLienQuan: true,
              loaiDoiTuong: true,
            },
          }),
          tx.thongBao.count({ where: { idNguoiDung: userId, daDoc: false } }),
        ])
        const items = rows.slice(0, query.limit).map(item)
        const last = rows.length > query.limit ? rows[query.limit - 1] : null
        return {
          items,
          unreadCount,
          nextCursor: last
            ? `${last.thoiGianGui.toISOString()}|${last.idThongBao}`
            : null,
        }
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
    )
  }

  async detail(
    userId: bigint,
    id: string
  ): Promise<z.infer<typeof NotificationsGetNotificationResponse>> {
    const notificationId = BigInt(id)
    if (notificationId > 9223372036854775807n)
      throw new BadRequestException({
        code: "VALIDATION_ERROR",
        message: "ID thông báo không hợp lệ",
      })
    return this.db.$transaction(async (tx) => {
      const row = await tx.thongBao.findFirst({
        where: { idThongBao: notificationId, idNguoiDung: userId },
        select: {
          idThongBao: true,
          loai: true,
          tieuDe: true,
          noiDung: true,
          daDoc: true,
          thoiGianGui: true,
          doiTuongLienQuan: true,
          loaiDoiTuong: true,
        },
      })
      if (!row)
        throw new NotFoundException({
          code: "NOT_FOUND",
          message: "Không tìm thấy thông báo",
        })
      if (!row.daDoc)
        await tx.thongBao.updateMany({
          where: {
            idThongBao: notificationId,
            idNguoiDung: userId,
            daDoc: false,
          },
          data: { daDoc: true },
        })
      return item({ ...row, daDoc: true })
    })
  }

  async markAll(
    userId: bigint
  ): Promise<z.infer<typeof NotificationsMarkAllReadResponse>> {
    const result = await this.db.thongBao.updateMany({
      where: { idNguoiDung: userId, daDoc: false },
      data: { daDoc: true },
    })
    return { updatedCount: result.count }
  }
}
