import { Injectable, UnauthorizedException } from "@nestjs/common"
import { timingSafeEqual } from "node:crypto"
import type { z } from "zod"
import type { MediaAuthAuthorizeBody } from "../../../../../packages/api-contract/src/generated/shop.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { publicStoreWhere } from "../shop-catalog/catalog-rules.js"
import { MediaServerService, TRANSCODER_USER } from "./media-server.service.js"

export type MediaAuthInput = z.infer<typeof MediaAuthAuthorizeBody>

/** live<id> là luồng gốc người bán phát; live<id>_hd / live<id>_sd cho người xem. */
const PATH = /^live([1-9][0-9]{0,18})(?:_(hd|sd))?$/

function deny(): never {
  throw new UnauthorizedException({
    code: "UNAUTHORIZED",
    message: "Không có quyền phát hoặc xem luồng này",
  })
}

function same(a: string, b: string) {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

/**
 * Hook xác thực MediaMTX (R-26): quyết định ai được phát hoặc xem luồng nào.
 * - Tài khoản nội bộ transcoder (mật khẩu MEDIA_SECRET): đọc luồng gốc, phát _hd/_sd.
 * - Người bán: phát vào live<id> bằng stream key của phiên chưa kết thúc.
 * - Người xem: đọc live<id>_hd/_sd khi phiên đang phát và gian hàng công khai.
 */
@Injectable()
export class MediaAuthService {
  constructor(
    private readonly db: PrismaService,
    private readonly media: MediaServerService
  ) {}

  async authorize(secret: string | undefined, input: MediaAuthInput) {
    if (!this.media.secretMatches(secret)) deny()
    if (
      input.user === TRANSCODER_USER &&
      this.media.secretMatches(input.password)
    )
      return
    const match = PATH.exec(input.path ?? "")
    if (!match) deny()
    const id = BigInt(match[1]!)
    const variant = match[2]
    const row = await this.db.phienLive.findUnique({
      where: { idPhien: id },
      select: { idCuaHang: true, trangThai: true, khoaPhat: true },
    })
    if (!row) deny()
    if (input.action === "publish") {
      if (variant || row.trangThai === "DaKetThuc") deny()
      if (!input.password || !same(input.password, row.khoaPhat)) deny()
      return
    }
    if (input.action === "read") {
      if (!variant || row.trangThai !== "DangPhat") deny()
      const store = await this.db.cuaHang.findFirst({
        where: { idCuaHang: row.idCuaHang, ...publicStoreWhere },
        select: { idCuaHang: true },
      })
      if (!store) deny()
      return
    }
    deny()
  }
}
