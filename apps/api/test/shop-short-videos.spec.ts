import "reflect-metadata"
import type { INestApplication } from "@nestjs/common"
import request from "supertest"
import {
  PublicShortVideosGetShortVideoResponse,
  PublicShortVideosListShortVideosResponse,
} from "../../../packages/api-contract/src/generated/shop.js"
import { ShopShortVideosController } from "../src/modules/shop-short-videos/shop-short-videos.controller.js"
import { ShopShortVideosService } from "../src/modules/shop-short-videos/shop-short-videos.service.js"
import { FakeDb } from "./shop-fake-db.js"
import { DAY, createShopApp, seed } from "./shop-test-app.js"

describe("API xem video ngắn (C-070, C-071)", () => {
  let app: INestApplication
  let fake: FakeDb
  const now = Date.now()

  beforeAll(async () => {
    fake = new FakeDb()
    app = (
      await createShopApp(
        fake,
        [ShopShortVideosController],
        [ShopShortVideosService]
      )
    ).app
  })
  afterAll(async () => {
    await app?.close()
  })

  const video = (id: bigint, store: bigint, daysAgo: number) => ({
    idVideo: id,
    idCuaHang: store,
    tieuDe: `Video ${id}`,
    moTa: id === 700n ? "Bàn gỗ sồi tự nhiên" : null,
    videoUrl: `/videos/${id}.mp4`,
    anhBia: `/covers/${id}.jpg`,
    createdAt: new Date(now - daysAgo * DAY),
    updatedAt: new Date(now - daysAgo * DAY),
  })

  beforeEach(() => {
    fake.tables = seed(new Date(now))
    fake.tables.sanPham!.push({
      idSanPham: 104n,
      maSanPham: "SP104",
      idCuaHang: 10n,
      tenSanPham: "Tủ đã ẩn",
      anh: null,
      details: {},
      trangThai: "An",
      deletedAt: null,
      moderationStatus: "DaDuyet",
    })
    fake.tables.videoNgan = [
      video(700n, 10n, 3),
      video(701n, 11n, 2),
      video(702n, 10n, 1),
      // Gian hàng 12 đang tạm đóng: không công khai.
      video(703n, 12n, 0),
    ]
    fake.tables.sanPhamVideo = [
      { idVideo: 700n, idSanPham: 104n, idCuaHang: 10n, thuTu: 0 },
      { idVideo: 700n, idSanPham: 100n, idCuaHang: 10n, thuTu: 1 },
      { idVideo: 703n, idSanPham: 102n, idCuaHang: 12n, thuTu: 0 },
    ]
  })

  const server = () => request(app.getHttpServer())
  const ids = (body: { items: { videoId: string }[] }) =>
    body.items.map((item) => item.videoId)

  it("C-070: khách xem được video mới trước, bỏ gian hàng không công khai và sản phẩm đã ẩn", async () => {
    const { body } = await server().get("/api/v1/short-videos").expect(200)
    const page = PublicShortVideosListShortVideosResponse.parse(body)
    expect(ids(page)).toEqual(["702", "701", "700"])
    expect(page.nextCursor).toBeNull()
    const oak = page.items[2]!
    expect(oak).toMatchObject({
      title: "Video 700",
      caption: "Bàn gỗ sồi tự nhiên",
      videoUrl: "/videos/700.mp4",
      coverImageUrl: "/covers/700.jpg",
      store: { storeId: "10", code: "CH10", name: "Shop Gỗ" },
    })
    expect(oak.products).toEqual([
      {
        productId: "100",
        productCode: "SP100",
        name: "Bàn gỗ",
        imageUrl: "/p/100.jpg",
        minPrice: "100000",
        status: "Hien",
      },
    ])
  })

  it("C-070: phân trang bằng cursor và lọc theo gian hàng", async () => {
    const first = await server().get("/api/v1/short-videos?limit=2").expect(200)
    expect(ids(first.body)).toEqual(["702", "701"])
    expect(first.body.nextCursor).toEqual(expect.any(String))
    const second = await server()
      .get("/api/v1/short-videos")
      .query({ limit: 2, cursor: first.body.nextCursor })
      .expect(200)
    expect(ids(second.body)).toEqual(["700"])
    expect(second.body.nextCursor).toBeNull()

    const store = await server()
      .get("/api/v1/short-videos?storeId=10")
      .expect(200)
    expect(ids(store.body)).toEqual(["702", "700"])
    const closed = await server()
      .get("/api/v1/short-videos?storeId=12")
      .expect(200)
    expect(closed.body.items).toEqual([])

    await server().get("/api/v1/short-videos?cursor=hong").expect(400)
    await server().get("/api/v1/short-videos?storeId=abc").expect(400)
    await server().get("/api/v1/short-videos?limit=0").expect(400)
  })

  it("C-071: chi tiết video; video gỡ hoặc gian hàng không công khai trả 404", async () => {
    const { body } = await server().get("/api/v1/short-videos/700").expect(200)
    expect(PublicShortVideosGetShortVideoResponse.parse(body).products).toEqual(
      [expect.objectContaining({ productId: "100" })]
    )
    const closed = await server().get("/api/v1/short-videos/703").expect(404)
    expect(closed.body.error.code).toBe("NOT_FOUND")
    await server().get("/api/v1/short-videos/999").expect(404)
    await server().get("/api/v1/short-videos/abc").expect(400)
  })
})
