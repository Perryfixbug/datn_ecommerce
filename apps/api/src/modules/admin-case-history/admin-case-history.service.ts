import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import type { z } from "zod"
import {
  CaseHistoryListCaseHistoryQueryParams,
  CaseHistoryListCaseHistoryResponse,
} from "../../../../../packages/api-contract/src/generated/admin.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { parseCaseId } from "../admin-cases/admin-cases.service.js"

export type HistoryQuery = z.infer<typeof CaseHistoryListCaseHistoryQueryParams>
type HistoryPage = z.infer<typeof CaseHistoryListCaseHistoryResponse>
const MAX_ID = 9223372036854775807n
@Injectable()
export class AdminCaseHistoryService {
  constructor(private readonly db: PrismaService) {}

  async list(query: HistoryQuery): Promise<HistoryPage> {
    const id = parseCaseId(query.caseId)
    const [cursorTime, cursorId] = query.cursor?.split("|") ?? []
    const cursor = cursorId ? BigInt(cursorId) : null
    if (
      cursor !== null &&
      (cursor > MAX_ID || Number.isNaN(new Date(cursorTime!).getTime()))
    )
      throw new BadRequestException({
        code: "VALIDATION_ERROR",
        message: "cursor không hợp lệ",
      })

    const exists =
      id.kind === "complaint"
        ? await this.db.khieuNai.findUnique({
            where: { idKhieuNai: id.id },
            select: { idKhieuNai: true },
          })
        : id.kind === "report"
          ? await this.db.baoCao.findUnique({
              where: { idBaoCao: id.id },
              select: { idBaoCao: true },
            })
          : await this.db.tranhChap.findUnique({
              where: {
                idDonHang_idCuaHang: {
                  idDonHang: id.id,
                  idCuaHang: id.storeId!,
                },
              },
              select: { idDonHang: true },
            })
    if (!exists)
      throw new NotFoundException({
        code: "NOT_FOUND",
        message: "Không tìm thấy hồ sơ",
      })

    const where =
      id.kind === "complaint"
        ? { idKhieuNai: id.id }
        : id.kind === "report"
          ? { idBaoCao: id.id }
          : { idDonHang: id.id, idCuaHang: id.storeId! }
    const rows = await this.db.lichSuXuLy.findMany({
      where: {
        ...where,
        ...(cursor !== null
          ? {
              OR: [
                { thoiGian: { gt: new Date(cursorTime!) } },
                {
                  thoiGian: new Date(cursorTime!),
                  idLichSuXuLy: { gt: cursor },
                },
              ],
            }
          : {}),
      },
      orderBy: [{ thoiGian: "asc" }, { idLichSuXuLy: "asc" }],
      take: query.limit + 1,
      select: {
        idLichSuXuLy: true,
        idNhanVien: true,
        hanhDong: true,
        ghiChu: true,
        thoiGian: true,
      },
    })
    const items = rows.slice(0, query.limit).map((row) => ({
      historyId: row.idLichSuXuLy.toString(),
      actorId: row.idNhanVien.toString(),
      action: row.hanhDong,
      reason: row.ghiChu,
      createdAt: row.thoiGian.toISOString(),
    }))
    return {
      items,
      nextCursor:
        rows.length > query.limit
          ? items.at(-1)!.createdAt + "|" + items.at(-1)!.historyId
          : null,
    }
  }
}
