import { Injectable, Logger } from "@nestjs/common"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import {
  MAX_VIDEO_HEIGHT,
  OFFLINE_GRACE_MS,
  STATUS_TTL_MS,
  sessionSelect,
  type SessionRow,
} from "./live-values.js"
import { LiveChatService } from "./live-chat.service.js"
import { MediaServerService } from "./media-server.service.js"

/**
 * Đồng bộ phiên đang phát với MediaMTX khi có người đọc: cập nhật lượt xem, ngắt luồng
 * cao hơn 720p và tự kết thúc phiên khi mất tín hiệu quá 2 phút. Mỗi phiên hỏi máy chủ
 * media tối đa một lần mỗi 10 giây trong một tiến trình.
 */
@Injectable()
export class LiveStatusService {
  private readonly logger = new Logger(LiveStatusService.name)
  private readonly checkedAt = new Map<bigint, number>()

  constructor(
    private readonly db: PrismaService,
    private readonly media: MediaServerService,
    private readonly chat: LiveChatService
  ) {}

  /** Trả phiên sau khi đồng bộ; lỗi máy chủ media không chặn việc đọc, giữ số liệu cũ. */
  async refresh(row: SessionRow, now = new Date()): Promise<SessionRow> {
    if (row.trangThai !== "DangPhat" || !this.media.configured()) return row
    const last = this.checkedAt.get(row.idPhien)
    if (last !== undefined && now.getTime() - last < STATUS_TTL_MS) return row
    this.checkedAt.set(row.idPhien, now.getTime())
    try {
      const state = await this.media.state(row.idPhien)
      if (state.live) {
        if (state.height !== null && state.height > MAX_VIDEO_HEIGHT)
          await this.media.kick(row.idPhien)
        return await this.save(row, {
          luotXemHienTai: state.viewerCount,
          luotXemCaoNhat: Math.max(row.luotXemCaoNhat, state.viewerCount),
          matTinHieuLuc: null,
        })
      }
      const lostAt = row.matTinHieuLuc ?? now
      if (now.getTime() - lostAt.getTime() < OFFLINE_GRACE_MS)
        return await this.save(row, {
          luotXemHienTai: 0,
          matTinHieuLuc: lostAt,
        })
      return (await this.finish(row, now)) ?? row
    } catch (error) {
      this.logger.warn(
        `Không đồng bộ được phiên live ${row.idPhien}: ${
          error instanceof Error ? error.message : "unknown"
        }`
      )
      return row
    }
  }

  private async save(
    row: SessionRow,
    data: {
      luotXemHienTai: number
      luotXemCaoNhat?: number
      matTinHieuLuc: Date | null
    }
  ) {
    await this.db.phienLive.updateMany({
      where: { idPhien: row.idPhien, trangThai: "DangPhat" },
      data,
    })
    return { ...row, ...data }
  }

  /**
   * Kết thúc phiên: ghi DaKetThuc trước (hook xác thực từ đó từ chối stream key và
   * người xem mới của phiên), đóng bình luận rồi ngắt người đang phát; lỗi ở hai bước
   * sau chỉ ghi log.
   */
  async finish(row: SessionRow, now = new Date()): Promise<SessionRow | null> {
    await this.db.phienLive.updateMany({
      where: { idPhien: row.idPhien, trangThai: { not: "DaKetThuc" } },
      data: {
        trangThai: "DaKetThuc",
        ketThucLuc: now,
        luotXemHienTai: 0,
        updatedAt: now,
      },
    })
    this.checkedAt.delete(row.idPhien)
    // Đóng khung bình luận của người đang xem và xóa bình luận tạm trong Redis.
    await this.chat.end(row.idPhien).catch((error: unknown) => {
      this.logger.warn(
        `Không đóng được bình luận của phiên ${row.idPhien}: ${
          error instanceof Error ? error.message : "unknown"
        }`
      )
    })
    if (this.media.configured())
      await this.media.kick(row.idPhien).catch((error: unknown) => {
        this.logger.warn(
          `Không ngắt được luồng sau khi kết thúc phiên ${row.idPhien}: ${
            error instanceof Error ? error.message : "unknown"
          }`
        )
      })
    return this.db.phienLive.findUnique({
      where: { idPhien: row.idPhien },
      select: sessionSelect,
    })
  }
}
