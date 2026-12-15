import { jest } from "@jest/globals"
import type { PrismaService } from "../src/infrastructure/database/prisma.service.js"
import type { RecommendationCandidatesService } from "../src/modules/shop-catalog/recommendation-candidates.service.js"
import type { ModelCandidates } from "../src/modules/shop-catalog/recommendation-scoring.js"
import { RecommendationService } from "../src/modules/shop-catalog/recommendation.service.js"

type Where = Record<string, unknown>
const old = (day: number) => new Date(Date.UTC(2025, 0, day))
const product = (idSanPham: bigint, idDanhMuc: bigint, day: number) => ({
  idSanPham,
  idDanhMuc,
  createdAt: old(day),
  danhSachBienThe: [{ tonKho: 1 }],
})

function setup(candidates: ModelCandidates | null = null) {
  const wheres: { table: string; where: Where }[] = []
  const record =
    (table: string, rows: unknown[]) => async (args: { where: Where }) => {
      wheres.push({ table, where: args.where })
      return rows
    }
  let catalogFetches = 0
  const db = {
    sanPham: {
      findMany: async () => {
        catalogFetches++
        return [
          product(1n, 7n, 1),
          product(2n, 7n, 2),
          product(3n, 8n, 3),
          product(4n, 9n, 4),
        ]
      },
    },
    // Người mua 5: mua sản phẩm 3 (ngày 10), thêm 1 vào giỏ (ngày 12), xem 4 (ngày 11).
    chiTietDonHang: {
      findMany: record("order", [
        { createdAt: old(10), bienThe: { idSanPham: 3n } },
      ]),
    },
    chiTietGioHang: {
      findMany: record("cart", [
        { ngayThem: old(12), bienThe: { idSanPham: 1n } },
      ]),
    },
    luotXemSanPham: {
      findMany: record("view", [{ idSanPham: 4n, xemLanCuoi: old(11) }]),
    },
  } as unknown as PrismaService
  const service = new RecommendationService(db, {
    get: () => candidates,
  } as unknown as RecommendationCandidatesService)
  return { service, wheres, fetches: () => catalogFetches }
}

describe("RecommendationService", () => {
  it("chỉ đọc lịch sử của người mua đang gọi, dùng làm ngữ cảnh và loại khỏi kết quả", async () => {
    const { service, wheres } = setup()
    const result = await service.recommend({
      recentProductIds: [],
      buyerId: 5n,
      limit: 8,
    })
    expect(wheres).toEqual([
      {
        table: "order",
        where: {
          donHangRieng: {
            trangThaiDon: { not: "DaHuy" },
            donHang: { idNguoiMua: 5n },
          },
        },
      },
      { table: "cart", where: { idNguoiMua: 5n } },
      { table: "view", where: { idNguoiMua: 5n } },
    ])
    // Ngữ cảnh 1 (giỏ, mới nhất), 4, 3 bị loại; 2 cùng danh mục với 1 nên được gợi ý.
    expect(result).toEqual([2n])
  })

  it("khách không có ngữ cảnh: không đọc lịch sử, dùng danh sách phổ biến của model", async () => {
    const { service, wheres } = setup({
      runId: "run-1",
      users: new Map(),
      products: new Map(),
      popular: new Map([
        [3n, 1],
        [1n, 0.5],
      ]),
    })
    const result = await service.recommend({ recentProductIds: [], limit: 3 })
    expect(wheres).toEqual([])
    expect(result).toEqual([3n, 1n, 4n])
  })

  it("dữ liệu hết hạn thì trả bản cũ ngay, nạp lại ở nền", async () => {
    let now = Date.now()
    const clock = jest.spyOn(Date, "now").mockImplementation(() => now)
    const { service, fetches } = setup()
    try {
      await service.recommend({ recentProductIds: [], limit: 2 })
      expect(fetches()).toBe(1)
      now += 6 * 60_000
      await expect(
        service.recommend({ recentProductIds: [], limit: 2 })
      ).resolves.toEqual([4n, 3n])
      expect(fetches()).toBe(2)
    } finally {
      clock.mockRestore()
    }
  })
})
