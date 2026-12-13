import { Injectable, Logger, NotFoundException } from "@nestjs/common"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { publicProductWhere } from "./catalog-rules.js"
import { RecommendationCandidatesService } from "./recommendation-candidates.service.js"
import {
  buildModel,
  modelScores,
  rankRecommendations,
  sessionContext,
  type Interaction,
  type RatingStat,
  type RecItem,
  type RecModel,
} from "./recommendation-scoring.js"

/**
 * Dữ liệu gợi ý được nạp lại (ở nền) sau khoảng này; đủ mới cho web demo, tránh
 * quét ~150.000 dòng đơn trên RDS mỗi phút.
 */
const CACHE_MS = 5 * 60_000
/** Số dòng đơn mỗi trang: mỗi trang sinh tối đa vài nghìn tham số IN, dưới giới hạn 32.767. */
const ORDER_LINE_PAGE = 5_000

type Snapshot = {
  model: RecModel
  interactions: Interaction[]
  loadedAt: number
}

type ProductDetails = {
  tags?: unknown
  specifications?: unknown
}

function attributesOf(details: unknown, phanLoai?: string | null) {
  const data =
    typeof details === "object" && details !== null
      ? (details as ProductDetails)
      : {}
  const tags = Array.isArray(data.tags)
    ? data.tags.filter((tag): tag is string => typeof tag === "string")
    : []
  const specs = Array.isArray(data.specifications)
    ? data.specifications.flatMap((spec: unknown) => {
        const row = spec as { name?: unknown; value?: unknown } | null
        return typeof row?.name === "string" && typeof row.value === "string"
          ? [row.name + ":" + row.value]
          : []
      })
    : []
  return [...tags, ...specs, ...(phanLoai ? [phanLoai] : [])]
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
    const { model, interactions } = await this.load()
    const history =
      input.buyerId === undefined
        ? []
        : interactions
            .filter((row) => row.userId === input.buyerId)
            .sort((a, b) => b.at.getTime() - a.at.getTime())
            .map((row) => row.productId)
    const context = sessionContext(
      input.productId,
      input.recentProductIds,
      history
    )
    const exclude = new Set([
      ...context.map((item) => item.id),
      ...(input.productId === undefined ? [] : [input.productId]),
    ])
    // Điểm model SageMaker (nếu đã nạp được từ S3) được trộn 0,6/0,4 với điểm API.
    const scores = modelScores(this.candidates.get(), context, input.buyerId)
    return rankRecommendations(model, context, exclude, input.limit, scores)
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
   * lại ở nền (nạp ~150.000 dòng đơn mất hơn 10 giây); chỉ lần đầu mới phải chờ.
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

  /**
   * Nạp toàn bộ sản phẩm công khai và tương tác (đơn hàng, giỏ, lượt xem) vào bộ
   * nhớ. Phù hợp quy mô hiện tại; khi dữ liệu lớn cần tính trước bảng tương đồng.
   */
  private async fetch(): Promise<Snapshot> {
    const [products, categories, orderLines, cartLines, views] =
      await Promise.all([
        this.db.sanPham.findMany({
          where: publicProductWhere,
          select: {
            idSanPham: true,
            idDanhMuc: true,
            tenSanPham: true,
            phanLoai: true,
            details: true,
            createdAt: true,
            danhSachBienThe: {
              where: { deletedAt: null },
              select: { gia: true, tonKho: true },
            },
          },
        }),
        this.db.danhMuc.findMany({
          select: { idDanhMuc: true, idDanhMucCha: true, tenDanhMuc: true },
        }),
        this.orderLines(),
        this.db.chiTietGioHang.findMany({
          select: {
            idNguoiMua: true,
            ngayThem: true,
            bienThe: { select: { idSanPham: true } },
          },
        }),
        this.db.luotXemSanPham.findMany({
          select: { idNguoiMua: true, idSanPham: true, xemLanCuoi: true },
        }),
      ])
    const categoryById = new Map(categories.map((row) => [row.idDanhMuc, row]))
    const items: RecItem[] = products.map((row) => {
      const category = categoryById.get(row.idDanhMuc)
      const prices = row.danhSachBienThe.map((variant) => Number(variant.gia))
      const attributes = attributesOf(row.details, row.phanLoai)
      return {
        id: row.idSanPham,
        categoryId: row.idDanhMuc,
        parentCategoryId: category?.idDanhMucCha ?? null,
        text: [row.tenSanPham, category?.tenDanhMuc ?? "", ...attributes].join(
          " "
        ),
        attributes,
        price: prices.length ? Math.min(...prices) : 0,
        inStock: row.danhSachBienThe.some((variant) => variant.tonKho > 0),
        createdAt: row.createdAt,
      }
    })
    const interactions: Interaction[] = [
      ...orderLines.flatMap((line) =>
        line.donHangRieng.trangThaiDon === "DaHuy"
          ? []
          : [
              {
                userId: line.donHangRieng.donHang.idNguoiMua,
                productId: line.bienThe.idSanPham,
                kind: "purchase" as const,
                at: line.createdAt,
              },
            ]
      ),
      ...cartLines.map((line) => ({
        userId: line.idNguoiMua,
        productId: line.bienThe.idSanPham,
        kind: "cart" as const,
        at: line.ngayThem,
      })),
      ...views.map((row) => ({
        userId: row.idNguoiMua,
        productId: row.idSanPham,
        kind: "view" as const,
        at: row.xemLanCuoi,
      })),
    ]
    const now = new Date()
    return {
      model: buildModel(
        items,
        interactions,
        await this.ratings(items.map((item) => item.id)),
        now
      ),
      interactions,
      loadedAt: now.getTime(),
    }
  }

  /**
   * Dòng đơn kèm sản phẩm và người mua, tải theo trang. Prisma nạp quan hệ lồng
   * bằng mệnh đề IN theo danh sách khóa; một lần tải hơn ~32.000 dòng vượt giới
   * hạn tham số của PostgreSQL (lỗi 500 khi DB có ~150.000 dòng đơn mô phỏng).
   */
  private async orderLines() {
    const rows = []
    let cursor:
      | { idDonHang: bigint; idCuaHang: bigint; idBienThe: bigint }
      | undefined
    for (;;) {
      const page = await this.db.chiTietDonHang.findMany({
        take: ORDER_LINE_PAGE,
        ...(cursor
          ? { skip: 1, cursor: { idDonHang_idCuaHang_idBienThe: cursor } }
          : {}),
        orderBy: [
          { idDonHang: "asc" },
          { idCuaHang: "asc" },
          { idBienThe: "asc" },
        ],
        select: {
          idDonHang: true,
          idCuaHang: true,
          idBienThe: true,
          createdAt: true,
          bienThe: { select: { idSanPham: true } },
          donHangRieng: {
            select: {
              trangThaiDon: true,
              donHang: { select: { idNguoiMua: true } },
            },
          },
        },
      })
      rows.push(...page)
      const last = page.at(-1)
      if (page.length < ORDER_LINE_PAGE || !last) return rows
      cursor = {
        idDonHang: last.idDonHang,
        idCuaHang: last.idCuaHang,
        idBienThe: last.idBienThe,
      }
    }
  }

  // Đánh giá lưu theo biến thể (R-25): cộng dồn về sản phẩm.
  private async ratings(ids: bigint[]) {
    const stats = new Map<bigint, RatingStat>()
    if (!ids.length) return stats
    const variants = await this.db.bienThe.findMany({
      where: { idSanPham: { in: ids } },
      select: { idBienThe: true, idSanPham: true },
    })
    if (!variants.length) return stats
    const productOf = new Map(
      variants.map((row) => [row.idBienThe, row.idSanPham])
    )
    const rows = await this.db.danhGia.groupBy({
      by: ["idBienThe"],
      where: { idBienThe: { in: [...productOf.keys()] } },
      _sum: { soSao: true },
      _count: { _all: true },
    })
    for (const row of rows) {
      const product = productOf.get(row.idBienThe)
      if (product === undefined) continue
      const stat = stats.get(product) ?? { sum: 0, count: 0 }
      stat.sum += row._sum.soSao ?? 0
      stat.count += row._count._all
      stats.set(product, stat)
    }
    return stats
  }
}
