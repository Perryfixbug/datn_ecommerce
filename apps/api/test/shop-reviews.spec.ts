import "reflect-metadata"
import { ConfigService } from "@nestjs/config"
import type { INestApplication } from "@nestjs/common"
import { Test } from "@nestjs/testing"
import request from "supertest"
import {
  ShopOrderReviewsGetOrderReviewStatusResponse,
  ShopProductReviewsListProductReviewsResponse,
  ShopStoreReviewsListStoreReviewsResponse,
} from "../../../packages/api-contract/src/generated/shop.js"
import { ApiExceptionFilter } from "../src/common/filters/api-exception.filter.js"
import { PrismaService } from "../src/infrastructure/database/prisma.service.js"
import { RedisService } from "../src/infrastructure/redis/redis.service.js"
import { AccessTokenGuard } from "../src/modules/auth/access-token.guard.js"
import { JwtService } from "../src/modules/auth/jwt.service.js"
import { NotificationWriter } from "../src/modules/shop-notifications/notification-writer.service.js"
import {
  maskName,
  ratingSummary,
  reviewWindow,
} from "../src/modules/shop-reviews/review-rules.js"
import {
  ShopOrderReviewsController,
  ShopProductReviewsController,
  ShopStoreReviewsController,
} from "../src/modules/shop-reviews/shop-reviews.controller.js"
import { ShopReviewsService } from "../src/modules/shop-reviews/shop-reviews.service.js"
import { Table, type Row } from "./in-memory-prisma.js"
import { mediaProviders } from "./media-test.js"

const DAY = 24 * 60 * 60 * 1000
const daysAgo = (days: number) => new Date(Date.now() - days * DAY)
const stores = [
  {
    idCuaHang: 10n,
    idNguoiBan: 70n,
    tenShop: "Gỗ Việt",
    trangThai: "HoatDong",
    trangThaiXacMinh: "DaXacMinh",
  },
  {
    idCuaHang: 13n,
    idNguoiBan: 71n,
    tenShop: "Tạm đóng",
    trangThai: "TamDong",
    trangThaiXacMinh: "DaXacMinh",
  },
]
const buyers: Record<string, string> = {
  "2": "Nguyễn Văn An",
  "3": "Trần Thị Bình",
}
const variants: Record<
  string,
  { idSanPham: bigint; name: string; variant: string }
> = {
  "1001": { idSanPham: 100n, name: "Ghế gỗ", variant: "Màu nâu" },
  "1002": { idSanPham: 100n, name: "Ghế gỗ", variant: "Màu đen" },
  "1003": { idSanPham: 101n, name: "Bàn trà", variant: "Tròn" },
}
const order = (
  id: bigint,
  buyer: bigint,
  status: string,
  receivedAt: Date | null,
  lines: string[],
  returnStatus: string | null = null
) => ({
  idDonHang: id,
  idCuaHang: 10n,
  idNguoiMua: buyer,
  trangThaiDon: status,
  thoiGianNhan: receivedAt,
  returnStatus,
  lines,
})
// Đánh giá sản phẩm lưu theo dòng biến thể (R-25).
const productReview = (
  orderId: bigint,
  variantId: bigint,
  rating: number,
  at: string,
  extra: Row = {}
) => ({
  idDonHang: orderId,
  idCuaHang: 10n,
  idBienThe: variantId,
  soSao: rating,
  noiDung: `Đánh giá ${orderId}`,
  anh: [] as string[],
  thoiGianDanhGia: new Date(at),
  phanHoiShop: null as string | null,
  thoiGianPhanHoi: null as Date | null,
  updatedAt: new Date(at),
  ...extra,
})

describe("Shop reviews HTTP (C-021, C-044, C-045)", () => {
  let app: INestApplication
  const tokens: Record<string, string> = {}
  let reviews: Table<Row>
  let storeReviews: Table<Row>
  let notifications: Table<Row>
  const orders = [
    order(500n, 2n, "DaNhan", daysAgo(5), ["1001", "1002", "1003"]),
    order(501n, 2n, "DaNhan", daysAgo(40), ["1001"]),
    order(502n, 2n, "DangGiao", null, ["1001"]),
    order(503n, 2n, "DaNhan", daysAgo(1), ["1003"], "ChoNguoiBan"),
    order(600n, 3n, "DaNhan", daysAgo(2), ["1001"]),
    order(498n, 3n, "DaNhan", daysAgo(20), ["1002"]),
    order(497n, 3n, "DaNhan", daysAgo(10), ["1001", "1002"]),
  ]
  const findOrder = (row: Row) =>
    orders.find(
      (item) =>
        item.idDonHang === row.idDonHang && item.idCuaHang === row.idCuaHang
    )!
  const line = (id: string) => ({
    idBienThe: BigInt(id),
    tenSanPham: variants[id]!.name,
    tenBienThe: variants[id]!.variant,
    bienThe: {
      idSanPham: variants[id]!.idSanPham,
      anh: id === "1002" ? "/v/1002.jpg" : null,
      sanPham: { anh: `/p/${variants[id]!.idSanPham}.jpg` },
    },
  })
  const orderView = (row: Row) => {
    const found = findOrder(row)
    return {
      donHang: {
        idNguoiMua: found.idNguoiMua,
        nguoiMua: { nguoiDung: { hoTen: buyers[found.idNguoiMua.toString()] } },
      },
    }
  }
  const reset = () => {
    reviews = new Table<Row>(
      [
        productReview(600n, 1001n, 5, "2026-11-20T10:00:00.000Z", {
          anh: ["/r/1.jpg"],
        }),
        productReview(501n, 1001n, 3, "2026-11-20T10:00:00.000Z"),
        // Cùng đơn, cùng thời điểm, hai biến thể: phân trang theo variantId.
        productReview(497n, 1001n, 2, "2026-11-15T10:00:00.000Z"),
        productReview(497n, 1002n, 4, "2026-11-15T10:00:00.000Z"),
        productReview(498n, 1002n, 4, "2026-11-10T10:00:00.000Z", {
          phanHoiShop: "Cảm ơn bạn",
          thoiGianPhanHoi: new Date("2026-11-11T10:00:00.000Z"),
        }),
      ],
      {
        key: ["idDonHang", "idCuaHang", "idBienThe"],
        view: (row) => ({
          chiTietDonHang: {
            ...line(String(row.idBienThe)),
            donHangRieng: orderView(row),
          },
        }),
      }
    )
    storeReviews = new Table<Row>(
      [
        {
          idDonHang: 600n,
          idCuaHang: 10n,
          soSao: 4,
          noiDung: "Shop tốt",
          anh: [],
          thoiGianDanhGia: new Date("2026-11-21T10:00:00.000Z"),
          phanHoiShop: null,
          thoiGianPhanHoi: null,
        },
      ],
      {
        key: ["idDonHang", "idCuaHang"],
        view: (row) => ({ donHangRieng: orderView(row) }),
      }
    )
    notifications = new Table<Row>([])
  }
  reset()
  const shopOrders = () =>
    new Table<Row>(
      orders.map((row) => ({
        idDonHang: row.idDonHang,
        idCuaHang: row.idCuaHang,
      })),
      {
        view: (row) => {
          const found = findOrder(row)
          return {
            ...orderView(row),
            danhSachChiTietDonHang: found.lines.map((id) => ({
              ...line(id),
              danhGia:
                reviews.rows.find(
                  (item) =>
                    item.idDonHang === row.idDonHang &&
                    item.idBienThe === BigInt(id)
                ) ?? null,
            })),
            trangThaiDon: found.trangThaiDon,
            thoiGianNhan: found.thoiGianNhan,
            cuaHang: stores[0],
            hoanHang: found.returnStatus
              ? { trangThai: found.returnStatus }
              : null,
            danhGiaCuaHang:
              storeReviews.rows.find(
                (item) => item.idDonHang === row.idDonHang
              ) ?? null,
          }
        },
      }
    )
  const db = {
    nguoiDung: {
      findUnique: async ({ where }: { where: { idNguoiDung: bigint } }) => ({
        trangThai: "HoatDong",
        authVersion: 0,
        vaiTro: where.idNguoiDung === 70n ? "NguoiBan" : "NguoiMua",
      }),
    },
    get danhGia() {
      return reviews
    },
    get danhGiaCuaHang() {
      return storeReviews
    },
    get thongBao() {
      return notifications
    },
    get donHangRieng() {
      return shopOrders()
    },
    cuaHang: new Table<Row>(stores),
    sanPham: new Table<Row>(
      [
        { idSanPham: 100n, idCuaHang: 10n },
        { idSanPham: 101n, idCuaHang: 10n },
        { idSanPham: 102n, idCuaHang: 13n },
      ].map((row) => ({
        ...row,
        trangThai: "Hien",
        moderationStatus: "DaDuyet",
        deletedAt: null,
      })),
      {
        view: (row) => ({
          cuaHang: stores.find((s) => s.idCuaHang === row.idCuaHang),
        }),
      }
    ),
    $transaction: async (work: (tx: unknown) => Promise<unknown>) => work(db),
  }

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [
        ShopProductReviewsController,
        ShopStoreReviewsController,
        ShopOrderReviewsController,
      ],
      providers: [
        ...mediaProviders(),
        ShopReviewsService,
        NotificationWriter,
        AccessTokenGuard,
        JwtService,
        {
          provide: ConfigService,
          useValue: { get: () => "test-secret-at-least-32-characters-long" },
        },
        { provide: PrismaService, useValue: db },
        {
          provide: RedisService,
          useValue: { isBlacklisted: async () => false },
        },
      ],
    }).compile()
    app = module.createNestApplication()
    app.setGlobalPrefix("api/v1")
    app.useGlobalFilters(new ApiExceptionFilter())
    await app.init()
    const jwt = module.get(JwtService)
    for (const [name, id, role] of [
      ["a", "2", "NguoiMua"],
      ["b", "3", "NguoiMua"],
      ["seller", "70", "NguoiBan"],
    ] as const)
      tokens[name] = await jwt.signAccessToken({
        id,
        role,
        name,
        email: `${name}@example.test`,
      })
  })
  beforeEach(reset)
  afterAll(async () => {
    await app?.close()
  })

  const http = () => request(app.getHttpServer())
  const orderPath = (orderId: string) => `/api/v1/orders/${orderId}/stores/10`
  type PublicItem = { reviewId: string; variantName: string | null }
  const reviewIds = (body: { items: PublicItem[] }) =>
    body.items.map((item) => item.reviewId)

  it("lists public product reviews of every variant with masked names, filters, summary and cursor", async () => {
    const all = await http().get("/api/v1/products/100/reviews").expect(200)
    expect(
      ShopProductReviewsListProductReviewsResponse.safeParse(all.body).success
    ).toBe(true)
    expect(reviewIds(all.body)).toEqual([
      "product:600:10:1001",
      "product:501:10:1001",
      "product:497:10:1002",
      "product:497:10:1001",
      "product:498:10:1002",
    ])
    expect(all.body.items[0]).toMatchObject({
      reviewerName: "T***h",
      variantName: "Màu nâu",
      imageUrls: ["/r/1.jpg"],
      reply: null,
    })
    expect(all.body.items.map((item: PublicItem) => item.variantName)).toEqual([
      "Màu nâu",
      "Màu nâu",
      "Màu đen",
      "Màu nâu",
      "Màu đen",
    ])
    expect(all.body.items[4].reply).toEqual({
      content: "Cảm ơn bạn",
      repliedAt: "2026-11-11T10:00:00.000Z",
    })
    expect(JSON.stringify(all.body)).not.toContain("Nguyễn")
    expect(all.body.summary).toEqual({
      average: 3.6,
      total: 5,
      breakdown: { one: 0, two: 1, three: 1, four: 2, five: 1 },
    })
    const other = await http().get("/api/v1/products/101/reviews").expect(200)
    expect(other.body).toMatchObject({ items: [], total: 0 })
    expect(other.body.summary.average).toBeNull()
    const five = await http()
      .get("/api/v1/products/100/reviews?rating=5")
      .expect(200)
    expect(five.body.total).toBe(1)
    expect(five.body.summary.total).toBe(5)
    const images = await http()
      .get("/api/v1/products/100/reviews?withImages=true")
      .expect(200)
    expect(reviewIds(images.body)).toEqual(["product:600:10:1001"])
    const first = await http()
      .get("/api/v1/products/100/reviews?limit=3")
      .expect(200)
    expect(first.body.nextCursor).toBe(
      "2026-11-15T10:00:00.000Z|product:497:10:1002"
    )
    const second = await http()
      .get("/api/v1/products/100/reviews")
      .query({ limit: "1", cursor: first.body.nextCursor })
      .expect(200)
    expect(reviewIds(second.body)).toEqual(["product:497:10:1001"])
  })

  it("rejects hidden products and invalid review queries", async () => {
    await http().get("/api/v1/products/102/reviews").expect(404)
    await http().get("/api/v1/products/999/reviews").expect(404)
    await http().get("/api/v1/products/100/reviews?rating=6").expect(400)
    await http().get("/api/v1/products/100/reviews?rating=2.5").expect(400)
    await http().get("/api/v1/products/100/reviews?withImages=yes").expect(400)
    await http()
      .get("/api/v1/products/100/reviews")
      .query({ cursor: "2026-11-20T10:00:00.000Z|store:600:10" })
      .expect(400)
  })

  it("lists public store reviews and hides closed stores", async () => {
    const page = await http().get("/api/v1/stores/10/reviews").expect(200)
    expect(
      ShopStoreReviewsListStoreReviewsResponse.safeParse(page.body).success
    ).toBe(true)
    expect(page.body.items).toEqual([
      expect.objectContaining({
        reviewId: "store:600:10",
        reviewerName: "T***h",
        variantName: null,
      }),
    ])
    expect(page.body.summary.average).toBe(4)
    await http().get("/api/v1/stores/13/reviews").expect(404)
  })

  it("shows the review status of the buyer's own completed shop order only", async () => {
    await http()
      .get(orderPath("500") + "/reviews")
      .expect(401)
    await http()
      .get(orderPath("500") + "/reviews")
      .auth(tokens.seller!, { type: "bearer" })
      .expect(403)
    await http()
      .get(orderPath("500") + "/reviews")
      .auth(tokens.b!, { type: "bearer" })
      .expect(404)
    const status = await http()
      .get(orderPath("500") + "/reviews")
      .auth(tokens.a!, { type: "bearer" })
      .expect(200)
    expect(
      ShopOrderReviewsGetOrderReviewStatusResponse.safeParse(status.body)
        .success
    ).toBe(true)
    expect(status.body).toMatchObject({
      orderId: "500",
      storeId: "10",
      storeName: "Gỗ Việt",
      canReview: true,
      storeReview: null,
      lines: [
        {
          productId: "100",
          variantId: "1001",
          productName: "Ghế gỗ",
          variantName: "Màu nâu",
          imageUrl: "/p/100.jpg",
          review: null,
        },
        {
          productId: "100",
          variantId: "1002",
          productName: "Ghế gỗ",
          variantName: "Màu đen",
          imageUrl: "/v/1002.jpg",
          review: null,
        },
        { productId: "101", variantId: "1003", variantName: "Tròn" },
      ],
    })
    const pending = await http()
      .get(orderPath("502") + "/reviews")
      .auth(tokens.a!, { type: "bearer" })
      .expect(200)
    expect(pending.body).toMatchObject({
      canReview: false,
      reviewDeadline: null,
    })
  })

  it("creates one product review per variant line of an eligible order and notifies the seller", async () => {
    const created = await http()
      .post(orderPath("500") + "/reviews")
      .auth(tokens.a!, { type: "bearer" })
      .send({
        variantId: "1001",
        rating: 5,
        content: "  Rất đẹp  ",
        imageUrls: ["/r/2.jpg"],
      })
      .expect(201)
    expect(created.body).toMatchObject({
      reviewId: "product:500:10:1001",
      rating: 5,
      content: "Rất đẹp",
      imageUrls: ["/r/2.jpg"],
      reply: null,
    })
    expect(notifications.rows).toEqual([
      expect.objectContaining({
        idNguoiDung: 70n,
        idCuaHang: 10n,
        loaiDoiTuong: "review",
        doiTuongLienQuan: "product:500:10:1001",
      }),
    ])
    const again = await http()
      .post(orderPath("500") + "/reviews")
      .auth(tokens.a!, { type: "bearer" })
      .send({ variantId: "1001", rating: 4, content: "Sửa" })
      .expect(409)
    expect(again.body.error.code).toBe("ALREADY_REVIEWED")
    // Biến thể khác của cùng sản phẩm trong đơn được đánh giá riêng.
    await http()
      .post(orderPath("500") + "/reviews")
      .auth(tokens.a!, { type: "bearer" })
      .send({ variantId: "1002", rating: 3, content: "Màu đen hơi nhạt" })
      .expect(201)
    const status = await http()
      .get(orderPath("500") + "/reviews")
      .auth(tokens.a!, { type: "bearer" })
      .expect(200)
    expect(
      status.body.lines.map(
        (item: { review: { reviewId: string } | null }) =>
          item.review?.reviewId ?? null
      )
    ).toEqual(["product:500:10:1001", "product:500:10:1002", null])
    expect(reviews.writes).toBe(2)
  })

  it("rejects ineligible, foreign or invalid product reviews without writing", async () => {
    const post = (orderId: string, body: object, token = tokens.a!) =>
      http()
        .post(orderPath(orderId) + "/reviews")
        .auth(token, { type: "bearer" })
        .send(body)
    const valid = { variantId: "1001", rating: 5, content: "Tốt" }
    expect((await post("501", valid).expect(409)).body.error.code).toBe(
      "REVIEW_EXPIRED"
    )
    expect((await post("502", valid).expect(409)).body.error.code).toBe(
      "ORDER_NOT_COMPLETED"
    )
    expect(
      (await post("503", { ...valid, variantId: "1003" }).expect(409)).body
        .error.code
    ).toBe("RETURN_IN_PROGRESS")
    expect(
      (await post("500", { ...valid, variantId: "1004" }).expect(400)).body
        .error.code
    ).toBe("VARIANT_NOT_IN_ORDER")
    await post("500", { rating: 5, content: "Tốt", productId: "100" }).expect(
      400
    )
    await post("500", valid, tokens.b).expect(404)
    await post("500", { ...valid, rating: 4.5 }).expect(400)
    await post("500", { ...valid, rating: 0 }).expect(400)
    await post("500", { ...valid, content: "   " }).expect(400)
    await post("500", {
      ...valid,
      imageUrls: Array(7).fill("/r/x.jpg"),
    }).expect(400)
    await post("500", { ...valid, extra: true }).expect(400)
    expect(reviews.writes).toBe(0)
    expect(notifications.writes).toBe(0)
  })

  it("creates one store review per shop order", async () => {
    const created = await http()
      .post(orderPath("500") + "/store-review")
      .auth(tokens.a!, { type: "bearer" })
      .send({ rating: 4, content: "Giao nhanh" })
      .expect(201)
    expect(created.body).toMatchObject({ reviewId: "store:500:10", rating: 4 })
    await http()
      .post(orderPath("500") + "/store-review")
      .auth(tokens.a!, { type: "bearer" })
      .send({ rating: 5, content: "Lần hai" })
      .expect(409)
    await http()
      .post(orderPath("501") + "/store-review")
      .auth(tokens.a!, { type: "bearer" })
      .send({ rating: 5, content: "Quá hạn" })
      .expect(409)
    expect(storeReviews.writes).toBe(1)
  })
})

describe("review rules", () => {
  const now = new Date("2026-11-29T00:00:00.000Z")
  it("allows reviews only for DaNhan orders within 30 days without an open return", () => {
    const received = new Date("2026-10-30T00:00:00.000Z")
    expect(
      reviewWindow(
        { trangThaiDon: "DaNhan", thoiGianNhan: received, returnStatus: null },
        now
      )
    ).toEqual({
      canReview: true,
      deadline: new Date("2026-11-29T00:00:00.000Z"),
      blocked: null,
    })
    expect(
      reviewWindow(
        {
          trangThaiDon: "DaNhan",
          thoiGianNhan: new Date(received.getTime() - 1),
          returnStatus: null,
        },
        now
      ).blocked
    ).toBe("EXPIRED")
    expect(
      reviewWindow(
        {
          trangThaiDon: "DaNhan",
          thoiGianNhan: received,
          returnStatus: "TuChoi",
        },
        now
      ).canReview
    ).toBe(true)
    expect(
      reviewWindow(
        { trangThaiDon: "DaGiao", thoiGianNhan: null, returnStatus: null },
        now
      ).blocked
    ).toBe("NOT_COMPLETED")
  })

  it("masks names and summarises ratings", () => {
    expect(maskName("An")).toBe("A***n")
    expect(maskName(" Á ")).toBe("Á***")
    expect(maskName("")).toBe("***")
    expect(ratingSummary({})).toEqual({
      average: null,
      total: 0,
      breakdown: { one: 0, two: 0, three: 0, four: 0, five: 0 },
    })
    expect(ratingSummary({ 5: 2, 4: 1 }).average).toBe(4.7)
  })
})
