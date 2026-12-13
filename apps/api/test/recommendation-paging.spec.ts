import type { PrismaService } from "../src/infrastructure/database/prisma.service.js"
import type { RecommendationCandidatesService } from "../src/modules/shop-catalog/recommendation-candidates.service.js"
import { RecommendationService } from "../src/modules/shop-catalog/recommendation.service.js"

type Line = {
  idDonHang: bigint
  idCuaHang: bigint
  idBienThe: bigint
  createdAt: Date
  bienThe: { idSanPham: bigint }
  donHangRieng: { trangThaiDon: string; donHang: { idNguoiMua: bigint } }
}

type FindArgs = {
  take: number
  skip?: number
  cursor?: {
    idDonHang_idCuaHang_idBienThe: {
      idDonHang: bigint
      idCuaHang: bigint
      idBienThe: bigint
    }
  }
}

describe("RecommendationService nạp dòng đơn theo trang", () => {
  it("tải đủ 12.000 dòng qua nhiều trang, mỗi trang không quá 5.000 dòng", async () => {
    // Hồi quy: tải một lần ~150.000 dòng kèm quan hệ làm Prisma vượt giới hạn tham số (lỗi 500).
    const lines: Line[] = Array.from({ length: 12_000 }, (_, index) => ({
      idDonHang: BigInt(index + 1),
      idCuaHang: 1n,
      idBienThe: 1n,
      createdAt: new Date("2026-01-01T00:00:00Z"),
      bienThe: { idSanPham: 1n },
      donHangRieng: {
        trangThaiDon: "DaNhan",
        donHang: { idNguoiMua: BigInt(index + 1) },
      },
    }))
    const calls: FindArgs[] = []
    const db = {
      sanPham: { findMany: async () => [] },
      danhMuc: { findMany: async () => [] },
      chiTietGioHang: { findMany: async () => [] },
      luotXemSanPham: { findMany: async () => [] },
      bienThe: { findMany: async () => [] },
      danhGia: { groupBy: async () => [] },
      chiTietDonHang: {
        findMany: async (args: FindArgs) => {
          calls.push(args)
          const after =
            args.cursor?.idDonHang_idCuaHang_idBienThe.idDonHang ?? 0n
          return lines
            .filter((line) => line.idDonHang > after)
            .slice(0, args.take)
        },
      },
    } as unknown as PrismaService
    const candidates = {
      get: () => null,
    } as unknown as RecommendationCandidatesService
    const service = new RecommendationService(db, candidates)

    await service.recommend({ recentProductIds: [], limit: 8 })

    expect(calls).toHaveLength(3)
    expect(calls.every((call) => call.take <= 5_000)).toBe(true)
    expect(calls[0]?.cursor).toBeUndefined()
    expect(calls[1]?.cursor?.idDonHang_idCuaHang_idBienThe.idDonHang).toBe(
      5_000n
    )
    expect(calls[2]?.cursor?.idDonHang_idCuaHang_idBienThe.idDonHang).toBe(
      10_000n
    )
  })
})
