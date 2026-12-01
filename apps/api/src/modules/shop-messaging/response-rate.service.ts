import { Injectable } from "@nestjs/common"
import { Prisma } from "../../../generated/prisma/client.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"

/**
 * R-02: số hội thoại có ít nhất một tin thật từ mỗi bên / số hội thoại có ít nhất
 * một tin thật từ người mua × 100, làm tròn đến 1%. Tin tự động bị loại khỏi cả
 * hai vế; null khi mẫu số bằng 0.
 */
export function responseRate(answered: number, asked: number): number | null {
  if (asked <= 0) return null
  return Math.round((Math.min(answered, asked) * 100) / asked)
}

/** Provider công khai tính tỷ lệ phản hồi cho catalog và người bán. */
@Injectable()
export class ResponseRateService {
  constructor(private readonly db: PrismaService) {}

  async forStores(storeIds: bigint[]): Promise<Map<string, number | null>> {
    const result = new Map<string, number | null>(
      storeIds.map((id) => [id.toString(), null])
    )
    if (storeIds.length === 0) return result
    const rows = await this.db.$queryRaw<
      { storeId: bigint; asked: number; answered: number }[]
    >(Prisma.sql`
      SELECT c."idCuaHang" AS "storeId",
        count(*) FILTER (WHERE b.has)::int AS asked,
        count(*) FILTER (WHERE b.has AND s.has)::int AS answered
      FROM "CuocTroChuyen" c
      CROSS JOIN LATERAL (SELECT EXISTS (
        SELECT 1 FROM "TinNhan" t WHERE t."idNguoiMua" = c."idNguoiMua"
          AND t."idCuaHang" = c."idCuaHang" AND t."benGui" = 'NguoiMua' AND NOT t."tuDong"
      ) AS has) b
      CROSS JOIN LATERAL (SELECT EXISTS (
        SELECT 1 FROM "TinNhan" t WHERE t."idNguoiMua" = c."idNguoiMua"
          AND t."idCuaHang" = c."idCuaHang" AND t."benGui" = 'CuaHang' AND NOT t."tuDong"
      ) AS has) s
      WHERE c."idCuaHang" IN (${Prisma.join(storeIds)})
      GROUP BY c."idCuaHang"
    `)
    for (const row of rows)
      result.set(
        row.storeId.toString(),
        responseRate(Number(row.answered), Number(row.asked))
      )
    return result
  }

  async forStore(storeId: bigint): Promise<number | null> {
    return (await this.forStores([storeId])).get(storeId.toString()) ?? null
  }
}
