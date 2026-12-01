import { SellerStoreReviewsListSellerReviewsResponse } from "../../../packages/api-contract/src/generated/shop.js"
import { SellerReviewsController } from "../src/modules/seller-reviews/seller-reviews.controller.js"
import { SellerReviewsService } from "../src/modules/seller-reviews/seller-reviews.service.js"
import { NotificationWriter } from "../src/modules/shop-notifications/notification-writer.service.js"
import { Table, type Row } from "./in-memory-prisma.js"
import {
  BUYER,
  createSellerApp,
  ownerStores,
  storeRow,
  type TestApp,
} from "./seller-engagement-app.js"

const T1 = new Date("2026-11-20T08:00:00.000Z")
const T2 = new Date("2026-11-21T08:00:00.000Z")

const order = (store: bigint, code: string) => ({
  maDonHangRieng: code,
  donHang: {
    idNguoiMua: BUYER,
    maDonHang: null,
    nguoiMua: { anhDaiDien: null, nguoiDung: { hoTen: "Nguyễn Văn An" } },
  },
})

const review = (
  idDonHang: bigint,
  idCuaHang: bigint,
  soSao: number,
  at: Date,
  extra: Row = {}
) => ({
  idDonHang,
  idCuaHang,
  soSao,
  noiDung: `Đánh giá ${idDonHang}`,
  anh: [] as string[],
  thoiGianDanhGia: at,
  phanHoiShop: null as string | null,
  thoiGianPhanHoi: null as Date | null,
  updatedAt: at,
  ...extra,
})

// Biến thể 501, 502 thuộc sản phẩm 100; 503 thuộc sản phẩm 101.
const variants: Record<string, { product: bigint; name: string }> = {
  "501": { product: 100n, name: "Ghế gỗ" },
  "502": { product: 100n, name: "Ghế gỗ" },
  "503": { product: 101n, name: "Bàn trà" },
}

describe("Seller reviews HTTP (S-032, S-033)", () => {
  let t: TestApp
  let products: Table<Row>
  let storeReviews: Table<Row>
  let notices: Table<Row>
  const reset = () => {
    products = new Table<Row>(
      [
        review(1n, 10n, 5, T2, { idBienThe: 501n }),
        review(1n, 10n, 3, T2, { idBienThe: 502n }),
        review(2n, 10n, 4, T1, {
          idBienThe: 503n,
          phanHoiShop: "Cảm ơn",
          thoiGianPhanHoi: T2,
        }),
        review(3n, 20n, 1, T2, { idBienThe: 501n }),
      ],
      {
        key: ["idDonHang", "idCuaHang", "idBienThe"],
        view: (row) => ({
          chiTietDonHang: {
            tenSanPham: variants[String(row.idBienThe)]!.name,
            tenBienThe: `Màu ${row.idBienThe}`,
            bienThe: { idSanPham: variants[String(row.idBienThe)]!.product },
            donHangRieng: order(row.idCuaHang as bigint, `DH${row.idDonHang}`),
          },
        }),
      }
    )
    storeReviews = new Table<Row>(
      [review(1n, 10n, 2, T2), review(3n, 20n, 5, T2)],
      {
        key: ["idDonHang", "idCuaHang"],
        view: (row) => ({
          donHangRieng: order(row.idCuaHang as bigint, `DH${row.idDonHang}`),
        }),
      }
    )
    notices = new Table<Row>([])
  }
  reset()

  beforeAll(async () => {
    t = await createSellerApp(
      [SellerReviewsController],
      [SellerReviewsService, NotificationWriter],
      {
        get cuaHang() {
          return new Table(ownerStores().map((store) => storeRow(store)))
        },
        get danhGia() {
          return products
        },
        get danhGiaCuaHang() {
          return storeReviews
        },
        get thongBao() {
          return notices
        },
      }
    )
  })
  beforeEach(reset)
  afterAll(async () => t?.app.close())

  const ids = (body: { items: { reviewId: string }[] }) =>
    body.items.map((item) => item.reviewId)

  it("rejects anonymous callers, buyers and stores of other sellers", async () => {
    await t.anonymous().get("/api/v1/seller/stores/10/reviews").expect(401)
    await t.as("buyer").get("/seller/stores/10/reviews").expect(403)
    await t.as("b").get("/seller/stores/10/reviews").expect(404)
    await t
      .as("b")
      .post("/seller/stores/10/reviews/store:1:10/reply", { content: "Hi" })
      .expect(404)
    expect(storeReviews.writes + products.writes).toBe(0)
  })

  it("lists product and store reviews of own store, newest first with summary", async () => {
    const res = await t.as("a").get("/seller/stores/10/reviews").expect(200)
    expect(
      SellerStoreReviewsListSellerReviewsResponse.safeParse(res.body).success
    ).toBe(true)
    expect(ids(res.body)).toEqual([
      "store:1:10",
      "product:1:10:502",
      "product:1:10:501",
      "product:2:10:503",
    ])
    expect(res.body).toMatchObject({
      total: 4,
      unrepliedCount: 3,
      summary: { total: 4, average: 3.5 },
    })
    expect(res.body.items[1]).toMatchObject({
      kind: "product",
      orderId: "1",
      orderCode: "DH1",
      productId: "100",
      productName: "Ghế gỗ",
      variantName: "Màu 502",
      buyerName: "Nguyễn Văn An",
      buyerAvatarUrl: null,
      reply: null,
    })
    expect(res.body.items[0]).toMatchObject({
      kind: "store",
      productId: null,
      variantName: null,
    })
    expect(res.body.items[3].reply).toEqual({
      content: "Cảm ơn",
      repliedAt: T2.toISOString(),
    })
  })

  it("filters by kind, rating, replied and product across variants", async () => {
    const get = async (query: string) =>
      (
        await t
          .as("a")
          .get("/seller/stores/10/reviews?" + query)
          .expect(200)
      ).body
    expect(ids(await get("kind=store"))).toEqual(["store:1:10"])
    expect(ids(await get("rating=4"))).toEqual(["product:2:10:503"])
    expect(ids(await get("replied=true"))).toEqual(["product:2:10:503"])
    const unreplied = await get("replied=false")
    expect(unreplied.total).toBe(3)
    expect(unreplied.unrepliedCount).toBe(3)
    const product = await get("productId=100")
    expect(ids(product)).toEqual(["product:1:10:502", "product:1:10:501"])
    expect(product.summary.total).toBe(4)
    await t.as("a").get("/seller/stores/10/reviews?replied=yes").expect(400)
    await t.as("a").get("/seller/stores/10/reviews?rating=2.5").expect(400)
    await t.as("a").get("/seller/stores/10/reviews?kind=all").expect(400)
  })

  it("paginates across both tables with a cursor", async () => {
    const seen: string[] = []
    let cursor: string | null = null
    do {
      const query: string = cursor
        ? `?limit=1&cursor=${encodeURIComponent(cursor)}`
        : "?limit=1"
      const res = await t
        .as("a")
        .get("/seller/stores/10/reviews" + query)
        .expect(200)
      seen.push(...ids(res.body))
      cursor = res.body.nextCursor
    } while (cursor)
    expect(seen).toEqual([
      "store:1:10",
      "product:1:10:502",
      "product:1:10:501",
      "product:2:10:503",
    ])
    await t
      .as("a")
      .get("/seller/stores/10/reviews?cursor=2026-11-21T08:00:00.000Z|store:1")
      .expect(400)
  })

  it("replies once, notifies the buyer and rejects a second reply", async () => {
    const res = await t
      .as("a")
      .post("/seller/stores/10/reviews/product:1:10:501/reply", {
        content: "  Cảm ơn bạn  ",
      })
      .expect(201)
    expect(res.body).toMatchObject({
      reviewId: "product:1:10:501",
      reply: { content: "Cảm ơn bạn" },
    })
    expect(notices.rows).toHaveLength(1)
    expect(notices.rows[0]).toMatchObject({
      idNguoiDung: BUYER,
      loaiDoiTuong: "review",
      doiTuongLienQuan: "product:1:10:501",
    })
    const again = await t
      .as("a")
      .post("/seller/stores/10/reviews/product:1:10:501/reply", {
        content: "Sửa",
      })
      .expect(409)
    expect(again.body.error.code).toBe("ALREADY_REPLIED")
    expect(
      products.rows.find(
        (row) => row.idBienThe === 501n && row.idDonHang === 1n
      )?.phanHoiShop
    ).toBe("Cảm ơn bạn")
    await t
      .as("a")
      .post("/seller/stores/10/reviews/store:1:10/reply", { content: "OK" })
      .expect(201)
    expect(notices.rows).toHaveLength(2)
  })

  it("hides reviews of other stores and validates input without writing", async () => {
    await t
      .as("a")
      .post("/seller/stores/10/reviews/product:3:20:501/reply", {
        content: "X",
      })
      .expect(404)
    await t
      .as("a")
      .post("/seller/stores/10/reviews/store:9:10/reply", { content: "X" })
      .expect(404)
    await t
      .as("a")
      .post("/seller/stores/10/reviews/store:1:10/reply", { content: "   " })
      .expect(400)
    await t
      .as("a")
      .post("/seller/stores/10/reviews/review:1/reply", { content: "X" })
      .expect(400)
    expect(products.writes + storeReviews.writes + notices.writes).toBe(0)
  })
})
