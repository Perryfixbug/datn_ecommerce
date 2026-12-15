import { Injectable, Logger, NotFoundException } from "@nestjs/common"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { publicProductWhere } from "./catalog-rules.js"
import { RecommendationCandidatesService } from "./recommendation-candidates.service.js"
import {
  rankRecommendations,
  REC,
  sessionContext,
  type RecItem,
} from "./recommendation-scoring.js"

/** Danh mục sản phẩm công khai được nạp lại (ở nền) sau khoảng này. */
const CACHE_MS = 5 * 60_000

type Snapshot = {
  items: Map<bigint, RecItem>
  loadedAt: number
}

@Injectable()
export class RecommendationService {
  private readonly logger = new Logger(RecommendationService.name)
  private snapshot: Snapshot | null = null
  private loading: Promise<Snapshot> | null = null

  constructor(
    private readonly db: PrismaService,
    private readonly candidates: RecommendationCandidatesService
  ) {}

  /** C-013: ID sản phẩm gợi ý theo thứ tự xếp hạng. */
  async recommend(input: {
    productId?: bigint
    recentProductIds: bigint[]
    buyerId?: bigint
    limit: number
  }): Promise<bigint[]> {
    const [{ items }, history] = await Promise.all([
      this.load(),
      input.buyerId === undefined
        ? Promise.resolve([])
        : this.history(input.buyerId),
    ])
    const context = sessionContext(
      input.productId,
      input.recentProductIds,
      history
    )
    const exclude = new Set([
      ...context.map((item) => item.id),
      ...(input.productId === undefined ? [] : [input.productId]),
    ])
    return rankRecommendations({
      items,
      context,
      exclude,
      limit: input.limit,
      candidates: this.candidates.get(),
      buyerId: input.buyerId,
      now: new Date(),
    })
  }

  /** Cộng một lượt xem cho người mua; sản phẩm không công khai trả 404. */
  async recordView(productId: bigint, buyerId: bigint | undefined) {
    const product = await this.db.sanPham.findFirst({
      where: { ...publicProductWhere, idSanPham: productId },
      select: { idSanPham: true },
    })
    if (!product)
      throw new NotFoundException({
        code: "PRODUCT_NOT_FOUND",
        message: "Không tìm thấy sản phẩm",
      })
    if (buyerId === undefined) return
    const now = new Date()
    await this.db.luotXemSanPham.upsert({
      where: {
        idNguoiMua_idSanPham: { idNguoiMua: buyerId, idSanPham: productId },
      },
      create: {
        idNguoiMua: buyerId,
        idSanPham: productId,
        xemLanDau: now,
        xemLanCuoi: now,
      },
      update: { soLan: { increment: 1 }, xemLanCuoi: now },
    })
  }

  /**
   * Dữ liệu còn hạn thì dùng ngay. Hết hạn mà đã có bản cũ thì trả bản cũ và nạp
   * lại ở nền; chỉ lần đầu mới phải chờ.
   */
  private async load(): Promise<Snapshot> {
    const current = this.snapshot
    if (current && Date.now() - current.loadedAt < CACHE_MS) return current
    this.loading ??= this.fetch()
      .then((snapshot) => {
        this.snapshot = snapshot
        return snapshot
      })
      .finally(() => {
        this.loading = null
      })
    if (!current) return this.loading
    // Lỗi nạp nền chỉ ghi log; bản cũ vẫn phục vụ đến lần thử sau.
    this.loading.catch((error: unknown) =>
      this.logger.warn(
        `Nạp lại dữ liệu gợi ý thất bại: ${error instanceof Error ? error.message : String(error)}`
      )
    )
    return current
  }

  /** Sản phẩm công khai với danh mục, ngày đăng và tình trạng còn hàng. */
  private async fetch(): Promise<Snapshot> {
    const products = await this.db.sanPham.findMany({
      where: publicProductWhere,
      select: {
        idSanPham: true,
        idDanhMuc: true,
        createdAt: true,
        danhSachBienThe: {
          where: { deletedAt: null },
          select: { tonKho: true },
        },
      },
    })
    return {
      items: new Map(
        products.map((row) => [
          row.idSanPham,
          {
            id: row.idSanPham,
            categoryId: row.idDanhMuc,
            inStock: row.danhSachBienThe.some((variant) => variant.tonKho > 0),
            createdAt: row.createdAt,
          },
        ])
      ),
      loadedAt: Date.now(),
    }
  }

  /**
   * Lịch sử của người mua, mới nhất trước: sản phẩm đã mua (trừ đơn đã hủy), đang
   * trong giỏ và đã xem. Chỉ đọc dữ liệu của người mua đang gọi.
   */
  private async history(buyerId: bigint): Promise<bigint[]> {
    const take = REC.maxContext
    const [orders, cart, views] = await Promise.all([
      this.db.chiTietDonHang.findMany({
        where: {
          donHangRieng: {
            trangThaiDon: { not: "DaHuy" },
            donHang: { idNguoiMua: buyerId },
          },
        },
        select: { createdAt: true, bienThe: { select: { idSanPham: true } } },
        orderBy: { createdAt: "desc" },
        take,
      }),
      this.db.chiTietGioHang.findMany({
        where: { idNguoiMua: buyerId },
        select: { ngayThem: true, bienThe: { select: { idSanPham: true } } },
        orderBy: { ngayThem: "desc" },
        take,
      }),
      this.db.luotXemSanPham.findMany({
        where: { idNguoiMua: buyerId },
        select: { idSanPham: true, xemLanCuoi: true },
        orderBy: { xemLanCuoi: "desc" },
        take,
      }),
    ])
    return [
      ...orders.map((row) => ({
        id: row.bienThe.idSanPham,
        at: row.createdAt,
      })),
      ...cart.map((row) => ({ id: row.bienThe.idSanPham, at: row.ngayThem })),
      ...views.map((row) => ({ id: row.idSanPham, at: row.xemLanCuoi })),
    ]
      .sort((a, b) => b.at.getTime() - a.at.getTime())
      .map((row) => row.id)
  }
}
