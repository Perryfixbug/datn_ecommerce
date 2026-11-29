import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import { randomBytes, randomUUID } from "node:crypto"
import type { z } from "zod"
import {
  ReportsResolveAdminReportBody,
  ReportsResolveAdminReportResponse,
} from "../../../../../packages/api-contract/src/generated/admin.js"
import { Prisma } from "../../../generated/prisma/client.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"

export type ReportResolutionInput = z.infer<
  typeof ReportsResolveAdminReportBody
>
const newId = () => randomBytes(8).readBigUInt64BE() & 0x7fffffffffffffffn || 1n

@Injectable()
export class AdminReportsService {
  constructor(private readonly db: PrismaService) {}

  async resolve(
    value: string,
    actorId: bigint,
    input: ReportResolutionInput
  ): Promise<z.infer<typeof ReportsResolveAdminReportResponse>> {
    const id = BigInt(value)
    if (id < 1n || id > 9223372036854775807n)
      throw new BadRequestException({
        code: "VALIDATION_ERROR",
        message: "ID báo cáo vượt miền bigint",
      })
    const reason = input.reason.trim()
    if (input.lockProduct && input.outcome !== "ViPham")
      throw new BadRequestException({
        code: "INVALID_REPORT_RESOLUTION",
        message: "Chỉ được khóa sản phẩm khi kết luận có vi phạm",
      })
    try {
      return await this.db.$transaction(
        async (tx) => {
          const report = await tx.baoCao.findUnique({
            where: { idBaoCao: id },
            select: { idNguoiMua: true, idSanPham: true },
          })
          if (!report)
            throw new NotFoundException({
              code: "NOT_FOUND",
              message: "Không tìm thấy báo cáo",
            })
          const now = new Date()
          const updated = await tx.baoCao.updateMany({
            where: { idBaoCao: id, trangThai: "ChoXuLy" },
            data: {
              trangThai: "DaKetLuan",
              ketQua: input.outcome,
              idNhanVien: actorId,
              thoiGianDong: now,
              updatedAt: now,
            },
          })
          if (updated.count !== 1) this.conflict()
          if (input.lockProduct) {
            const before = await tx.sanPham.findFirst({
              where: { idSanPham: report.idSanPham, deletedAt: null },
              select: { trangThai: true },
            })
            if (!before)
              throw new ConflictException({
                code: "PRODUCT_CONFLICT",
                message: "Sản phẩm đã bị xóa",
              })
            const product = await tx.sanPham.updateMany({
              where: {
                idSanPham: report.idSanPham,
                deletedAt: null,
                trangThai: before.trangThai,
              },
              data: { trangThai: "Khoa", updatedAt: now },
            })
            if (product.count !== 1)
              throw new ConflictException({
                code: "PRODUCT_CONFLICT",
                message: "Trạng thái sản phẩm vừa thay đổi",
              })
            await tx.auditLog.create({
              data: {
                id: randomUUID(),
                resourceType: "product",
                resourceId: report.idSanPham,
                actorId,
                action: "lock",
                previousStatus: before.trangThai,
                nextStatus: "Khoa",
                metadata: { reportId: value, reason },
                createdAt: now,
              },
            })
          }
          await tx.lichSuXuLy.create({
            data: {
              idLichSuXuLy: newId(),
              idBaoCao: id,
              idNhanVien: actorId,
              hanhDong: input.outcome,
              ghiChu: reason,
              thoiGian: now,
            },
          })
          await tx.thongBao.create({
            data: {
              idThongBao: newId(),
              idNguoiDung: report.idNguoiMua,
              loai: "HeThong",
              tieuDe: "Kết quả xử lý báo cáo vi phạm",
              noiDung: input.outcome + ": " + reason,
              thoiGianGui: now,
              doiTuongLienQuan: "report:" + value,
            },
          })
          return {
            reportId: value,
            status: "DaKetLuan",
            outcome: input.outcome,
            reason,
            handlerId: actorId.toString(),
            closedAt: now.toISOString(),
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
      message: "Báo cáo đã được kết luận hoặc vừa thay đổi; tải lại hồ sơ",
    })
  }
}
