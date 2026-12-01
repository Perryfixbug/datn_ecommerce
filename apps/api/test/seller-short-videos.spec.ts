import "reflect-metadata"
import type { INestApplication } from "@nestjs/common"
import request from "supertest"
import {
  SellerShortVideosGetShortVideoResponse,
  SellerShortVideosListResponse,
} from "../../../packages/api-contract/src/generated/shop.js"
import { SellerShortVideosController } from "../src/modules/seller-short-videos/seller-short-videos.controller.js"
import { SellerShortVideosService } from "../src/modules/seller-short-videos/seller-short-videos.service.js"
import { FakeDb } from "./shop-fake-db.js"
import { cloudinaryEnv, fakeCloudinary } from "./media-test.js"
import { BUYER_A, DAY, SELLER, createShopApp, seed } from "./shop-test-app.js"

type Row = Record<string, unknown>

const OTHER_SELLER = 4n

describe("API video ngắn người bán (S-059–S-061)", () => {
  let app: INestApplication
  let fake: FakeDb
  const tokens = new Map<bigint, string>()
  const now = Date.now()
  const cloud = fakeCloudinary()

  beforeAll(async () => {
    fake = new FakeDb()
    const created = await createShopApp(
      fake,
      [SellerShortVideosController],
      [SellerShortVideosService],
      cloudinaryEnv,
      cloud.fetch
    )
    app = created.app
    tokens.set(SELLER, await created.token(SELLER, "NguoiBan"))
    tokens.set(OTHER_SELLER, await created.token(OTHER_SELLER, "NguoiBan"))
    tokens.set(BUYER_A, await created.token(BUYER_A))
  })
  afterAll(async () => {
    await app?.close()
  })

  const product = (id: bigint, store: bigint, overrides: Row = {}) => ({
    idSanPham: id,
    idCuaHang: store,
    tenSanPham: `SP ${id}`,
    anh: null,
    details: {},
    trangThai: "Hien",
    deletedAt: null,
    ...overrides,
  })
  const video = (
    id: bigint,
    store: bigint,
    title: string,
    daysAgo: number
  ) => ({
    idVideo: id,
    idCuaHang: store,
    tieuDe: title,
    moTa: null,
    videoUrl: `/videos/${id}.mp4`,
    anhBia: `/covers/${id}.jpg`,
    createdAt: new Date(now - daysAgo * DAY),
    updatedAt: new Date(now - daysAgo * DAY),
  })

  beforeEach(() => {
    fake.tables = seed(new Date(now))
    fake.tables.nguoiDung!.push({
      idNguoiDung: OTHER_SELLER,
      vaiTro: "NguoiBan",
      trangThai: "HoatDong",
      authVersion: 0,
    })
    fake.tables.cuaHang!.push({
      idCuaHang: 20n,
      idNguoiBan: OTHER_SELLER,
      tenShop: "Shop Khác",
      trangThai: "HoatDong",
      trangThaiXacMinh: "DaXacMinh",
    })
    fake.tables.sanPham!.push(
      product(104n, 10n, {
        details: { imageUrls: ["/p/104-a.jpg", "/p/104-b.jpg"] },
      }),
      product(105n, 10n, { trangThai: "Khoa" }),
      product(106n, 10n, { deletedAt: new Date(now - DAY) }),
      product(107n, 10n, { trangThai: "An" }),
      product(108n, 20n)
    )
    fake.tables.videoNgan = [
      video(700n, 10n, "Bàn gỗ sồi", 3),
      video(701n, 10n, "Đèn ngủ", 2),
      video(702n, 10n, "Bàn trà", 1),
      video(800n, 20n, "Video shop khác", 1),
    ]
    fake.tables.sanPhamVideo = [
      { idVideo: 700n, idSanPham: 104n, idCuaHang: 10n, thuTu: 1 },
      { idVideo: 700n, idSanPham: 100n, idCuaHang: 10n, thuTu: 0 },
      { idVideo: 701n, idSanPham: 105n, idCuaHang: 10n, thuTu: 0 },
      { idVideo: 800n, idSanPham: 108n, idCuaHang: 20n, thuTu: 0 },
    ]
  })

  const base = (store: bigint = 10n) =>
    `/api/v1/seller/stores/${store}/short-videos`
  const auth = (user: bigint) => tokens.get(user)!
  const server = () => request(app.getHttpServer())
  const input = (overrides: Row = {}) => ({
    title: "Sofa mới",
    caption: "Sofa vải nỉ",
    videoUrl: "https://cdn.example.com/v/sofa.mp4",
    coverImageUrl: "/covers/sofa.jpg",
    productIds: ["104", "100"],
    ...overrides,
  })

  it("yêu cầu phiên người bán và quyền sở hữu gian hàng", async () => {
    await server().get(base()).expect(401)
    await server().get(base()).set("Authorization", auth(BUYER_A)).expect(403)
    await server().get(base(20n)).set("Authorization", auth(SELLER)).expect(404)
    await server()
      .get(`${base()}/800`)
      .set("Authorization", auth(SELLER))
      .expect(404)
    await server()
      .post(base(20n))
      .set("Authorization", auth(SELLER))
      .send(input({ productIds: [] }))
      .expect(404)
    expect(fake.tables.videoNgan).toHaveLength(4)
  })

  it("liệt kê mới nhất trước, tìm theo tiêu đề và phân trang", async () => {
    const res = await server()
      .get(base())
      .set("Authorization", auth(SELLER))
      .expect(200)
    const list = SellerShortVideosListResponse.parse(res.body)
    expect(list.total).toBe(3)
    expect(list.items.map((item) => item.videoId)).toEqual([
      "702",
      "701",
      "700",
    ])
    expect(list.items[2]!.products).toEqual([
      {
        productId: "100",
        name: "Bàn gỗ",
        imageUrl: "/p/100.jpg",
        status: "Hien",
      },
      {
        productId: "104",
        name: "SP 104",
        imageUrl: "/p/104-a.jpg",
        status: "Hien",
      },
    ])
    expect(list.items[1]!.products[0]!.status).toBe("Khoa")

    const search = await server()
      .get(`${base()}?search=B%C3%80N`)
      .set("Authorization", auth(SELLER))
      .expect(200)
    expect(search.body.items.map((item: Row) => item.videoId)).toEqual([
      "702",
      "700",
    ])
    const first = await server()
      .get(`${base()}?limit=2`)
      .set("Authorization", auth(SELLER))
      .expect(200)
    expect(first.body.items).toHaveLength(2)
    const next = await server()
      .get(`${base()}?limit=2&cursor=${first.body.nextCursor}`)
      .set("Authorization", auth(SELLER))
      .expect(200)
    expect(next.body.items.map((item: Row) => item.videoId)).toEqual(["700"])
    expect(next.body.nextCursor).toBeNull()
    for (const query of ["limit=0", "limit=51", "limit=2.5", "cursor=x"])
      await server()
        .get(`${base()}?${query}`)
        .set("Authorization", auth(SELLER))
        .expect(400)
  })

  it("đăng video công bố ngay với sản phẩm theo thứ tự gắn", async () => {
    const res = await server()
      .post(base())
      .set("Authorization", auth(SELLER))
      .send(input({ productIds: ["107", "104", "100"] }))
      .expect(201)
    const created = SellerShortVideosGetShortVideoResponse.parse(res.body)
    expect(created).toMatchObject({
      title: "Sofa mới",
      caption: "Sofa vải nỉ",
      videoUrl: "https://cdn.example.com/v/sofa.mp4",
      coverImageUrl: "/covers/sofa.jpg",
    })
    expect(
      created.products.map((item) => [item.productId, item.status])
    ).toEqual([
      ["107", "An"],
      ["104", "Hien"],
      ["100", "Hien"],
    ])
    const links = fake.tables.sanPhamVideo!.filter(
      (row) => String(row.idVideo) === created.videoId
    )
    expect(links.map((row) => [row.idSanPham, row.thuTu])).toEqual([
      [107n, 0],
      [104n, 1],
      [100n, 2],
    ])
    const plain = await server()
      .post(base())
      .set("Authorization", auth(SELLER))
      .send({
        title: "Không gắn",
        videoUrl: "/v/a.mp4",
        coverImageUrl: "/c/a.jpg",
        caption: "",
      })
      .expect(201)
    expect(plain.body).toMatchObject({ caption: null, products: [] })
  })

  it("từ chối dữ liệu sai, sản phẩm khóa và gian hàng không được bán mà không ghi dữ liệu", async () => {
    const post = (body: unknown, store = 10n) =>
      server()
        .post(base(store))
        .set("Authorization", auth(SELLER))
        .send(body as object)
    const bad = [
      input({ productIds: ["104", "104"] }),
      input({ productIds: ["101"] }),
      input({ productIds: ["108"] }),
      input({ productIds: ["106"] }),
      input({ productIds: ["999"] }),
      input({ productIds: ["100", "104", "107", "1", "2", "3", "4"] }),
      input({ videoUrl: "http://cdn.example.com/v.mp4" }),
      input({ coverImageUrl: "//evil.example.com/c.jpg" }),
      input({ title: "   " }),
      input({ title: "x".repeat(151) }),
      input({ caption: "x".repeat(2001) }),
      input({ viewCount: 1 }),
    ]
    for (const body of bad) await post(body).expect(400)
    const locked = await post(input({ productIds: ["105"] })).expect(409)
    expect(locked.body.error.code).toBe("PRODUCT_LOCKED")
    const closed = await post(input(), 12n).expect(409)
    expect(closed.body.error.code).toBe("STORE_NOT_SELLING")
    expect(fake.tables.videoNgan).toHaveLength(4)
    expect(fake.tables.sanPhamVideo).toHaveLength(4)
  })

  it("ảnh bìa tùy chọn: lấy khung hình video Cloudinary, video ngoài bắt buộc có ảnh bìa", async () => {
    const send = (method: "post" | "patch", path: string, body: unknown) =>
      server()
        [method](base() + path)
        .set("Authorization", auth(SELLER))
        .send(body as object)
    const cdn = "https://res.cloudinary.com/anha-test/video/upload"
    const still = "https://res.cloudinary.com/anha-test/video/upload/so_1/"
    const before = fake.tables.videoNgan!.length

    const external = await send("post", "", {
      ...input(),
      coverImageUrl: undefined,
    }).expect(400)
    expect(external.body.error.code).toBe("COVER_IMAGE_REQUIRED")
    expect(fake.tables.videoNgan).toHaveLength(before)

    // Video tải tạm được chuyển vào thư mục video rồi lấy khung hình từ URL cuối.
    const created = await send("post", "", {
      ...input(),
      videoUrl: `${cdn}/v1/anha/tam/${SELLER}/video/x1.mp4`,
      coverImageUrl: null,
    }).expect(201)
    const id = created.body.videoId as string
    const finalId = cloud.calls.at(-1)!.params.to_public_id!
    expect(finalId).toMatch(
      new RegExp(`^anha/cua-hang/CH10/video/${id}/video-[a-z0-9]{6}$`)
    )
    expect(created.body.coverImageUrl).toBe(`${still}${finalId}.jpg`)

    // Đổi video khi ảnh bìa đang tự lấy: lấy lại khung hình từ video mới.
    const moved = await send("patch", "/" + id, {
      videoUrl: `${cdn}/v3/anha/cua-hang/CH10/video/${id}/video-moi.mp4`,
    }).expect(200)
    expect(moved.body.coverImageUrl).toBe(
      `${still}anha/cua-hang/CH10/video/${id}/video-moi.jpg`
    )
    // Ảnh bìa tự chọn được giữ khi đổi video.
    await send("patch", "/" + id, {
      coverImageUrl: "/covers/tu-chon.jpg",
    }).expect(200)
    const kept = await send("patch", "/" + id, {
      videoUrl: `${cdn}/v4/anha/cua-hang/CH10/video/${id}/video-khac.mp4`,
    }).expect(200)
    expect(kept.body.coverImageUrl).toBe("/covers/tu-chon.jpg")
    // null lấy lại khung hình; video ngoài thì 400.
    const reset = await send("patch", "/" + id, { coverImageUrl: null }).expect(
      200
    )
    expect(reset.body.coverImageUrl).toBe(
      `${still}anha/cua-hang/CH10/video/${id}/video-khac.jpg`
    )
    const refused = await send("patch", "/701", { coverImageUrl: null }).expect(
      400
    )
    expect(refused.body.error.code).toBe("COVER_IMAGE_REQUIRED")
  })

  it("cập nhật một phần; sản phẩm đã gắn rồi bị khóa vẫn giữ được, gắn mới sản phẩm khóa bị chặn", async () => {
    const patch = (id: string, body: unknown, user = SELLER) =>
      server()
        .patch(`${base()}/${id}`)
        .set("Authorization", auth(user))
        .send(body as object)
    const titled = await patch("701", { title: "Đèn ngủ gỗ" }).expect(200)
    expect(titled.body).toMatchObject({
      title: "Đèn ngủ gỗ",
      videoUrl: "/videos/701.mp4",
    })
    expect(titled.body.products.map((item: Row) => item.productId)).toEqual([
      "105",
    ])
    const kept = await patch("701", {
      productIds: ["100", "105"],
      caption: "Mô tả",
    }).expect(200)
    expect(kept.body.products.map((item: Row) => item.productId)).toEqual([
      "100",
      "105",
    ])
    expect(kept.body.caption).toBe("Mô tả")
    const cleared = await patch("701", {
      caption: null,
      productIds: [],
    }).expect(200)
    expect(cleared.body).toMatchObject({ caption: null, products: [] })

    const locked = await patch("700", { productIds: ["105"] }).expect(409)
    expect(locked.body.error.code).toBe("PRODUCT_LOCKED")
    expect(
      fake.tables.sanPhamVideo!.filter((row) => row.idVideo === 700n)
    ).toHaveLength(2)
    await patch("700", { title: "" }).expect(400)
    await patch("700", { videoUrl: "ftp://x" }).expect(400)
    await patch("800", { title: "Chiếm quyền" }).expect(404)
    await server()
      .patch(`${base(20n)}/800`)
      .set("Authorization", auth(SELLER))
      .send({ title: "Chiếm quyền" })
      .expect(404)
    expect(
      fake.tables.videoNgan!.find((row) => row.idVideo === 800n)
    ).toMatchObject({ tieuDe: "Video shop khác" })
  })

  it("gỡ video là xóa cứng video và liên kết; gọi lặp trả 404", async () => {
    await server()
      .delete(`${base(20n)}/800`)
      .set("Authorization", auth(SELLER))
      .expect(404)
    await server()
      .delete(`${base()}/800`)
      .set("Authorization", auth(SELLER))
      .expect(404)
    expect(fake.tables.videoNgan).toHaveLength(4)

    await server()
      .delete(`${base()}/700`)
      .set("Authorization", auth(SELLER))
      .expect(204)
    expect(fake.tables.videoNgan!.map((row) => row.idVideo)).toEqual([
      701n,
      702n,
      800n,
    ])
    expect(fake.tables.sanPhamVideo!.some((row) => row.idVideo === 700n)).toBe(
      false
    )
    await server()
      .delete(`${base()}/700`)
      .set("Authorization", auth(SELLER))
      .expect(404)
    await server()
      .get(`${base()}/700`)
      .set("Authorization", auth(SELLER))
      .expect(404)
  })
})
