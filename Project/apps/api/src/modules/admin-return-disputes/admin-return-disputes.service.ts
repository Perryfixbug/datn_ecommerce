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
  constructor(private readonly db: PrismaService) {}

  async decide(
    disputeId: string,
    actorId: bigint,
    input: DecisionInput
  ): Promise<DecisionResult> {
    const ids = parseDisputeId(disputeId)
    const reason = input.reason.trim()
    try {
      return await this.db.$transaction(
        async (tx) => {
          const dispute = await tx.tranhChap.findUnique({
            where: { idDonHang_idCuaHang: ids },
            select: {
              hoanHang: {
                select: {
                  donHangRieng: {
                    select: {
                      donHang: { select: { idNguoiMua: true } },
                      cuaHang: { select: { idNguoiBan: true } },
                    },
                  },
                },
              },
            },
          })
          if (!dispute)
            throw new NotFoundException({
              code: "NOT_FOUND",
              message: "Không tìm thấy tranh chấp",
            })

          const now = new Date()
          const updated = await tx.tranhChap.updateMany({
            where: { ...ids, trangThaiTranhChap: "ChoXuLy" },
            data: {
              trangThaiTranhChap: "DaPhanQuyet",
              ketQua: input.outcome,
              lyDoPhanQuyet: reason,
              idNhanVien: actorId,
              thoiDiemPhanXu: now,
              updatedAt: now,
            },
          })
          if (updated.count !== 1) this.conflict()

          await tx.lichSuXuLy.create({
            data: {
              idLichSuXuLy: nextId(),
              ...ids,
              idNhanVien: actorId,
              hanhDong: input.outcome,
              ghiChu: reason,
              thoiGian: now,
            },
          })
          const recipients = new Set([
            dispute.hoanHang.donHangRieng.donHang.idNguoiMua,
            dispute.hoanHang.donHangRieng.cuaHang.idNguoiBan,
          ])
          for (const idNguoiDung of recipients) {
            await tx.thongBao.create({
              data: {
                idThongBao: nextId(),
                idNguoiDung,
                loai: "TranhChap",
                tieuDe: "Kết quả phân xử tranh chấp hoàn hàng",
                noiDung: input.outcome + ": " + reason,
                thoiGianGui: now,
                doiTuongLienQuan: disputeId,
              },
            })
          }
          return {
            disputeId,
            status: "DaPhanQuyet",
            outcome: input.outcome,
            reason,
            handlerId: actorId.toString(),
            decidedAt: now.toISOString(),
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
