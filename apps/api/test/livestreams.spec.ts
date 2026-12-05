import "reflect-metadata"
import type { ConfigService } from "@nestjs/config"
import type { INestApplication } from "@nestjs/common"
import request from "supertest"
import {
  PublicLivestreamsGetLivestreamResponse,
  PublicLivestreamsListLivestreamsResponse,
  SellerLivestreamsGetIngestResponse,
  SellerLivestreamsGetLivestreamResponse,
  SellerLivestreamsListResponse,
} from "../../../packages/api-contract/src/generated/shop.js"
import { MediaAuthController } from "../src/modules/livestreams/media-auth.controller.js"
import { MediaAuthService } from "../src/modules/livestreams/media-auth.service.js"
import {
  MediaServerService,
  type MediaFetch,
} from "../src/modules/livestreams/media-server.service.js"
import { LiveChatService } from "../src/modules/livestreams/live-chat.service.js"
import { LiveStatusService } from "../src/modules/livestreams/live-status.service.js"
import { shortName } from "../src/modules/livestreams/live-values.js"
import { SellerLivestreamsController } from "../src/modules/livestreams/seller-livestreams.controller.js"
import { SellerLivestreamsService } from "../src/modules/livestreams/seller-livestreams.service.js"
import { ShopLivestreamsController } from "../src/modules/livestreams/shop-livestreams.controller.js"
import { ShopLivestreamsService } from "../src/modules/livestreams/shop-livestreams.service.js"
import { FakeDb } from "./shop-fake-db.js"
import {
  BUYER_A,
  BUYER_B,
  SELLER,
  createShopApp,
  seed,
} from "./shop-test-app.js"

type Row = Record<string, unknown>

const OTHER_SELLER = 4n
const MINUTE = 60_000

const SECRET = "media-secret-for-tests"

/**
 * MediaMTX giả qua fetch: trạng thái luồng chỉnh được trong từng test, ghi lại các lệnh
 * ngắt kết nối. MediaServerService thật gọi vào đây nên kiểm tra luôn cách gọi API.
 */
function fakeMedia() {
  const state = {
    configured: true,
    live: false,
    height: 720 as number | null,
    hd: 0,
    sd: 0,
    kicks: [] as string[],
    calls: [] as string[],
  }
  const env = (): Record<string, string | undefined> =>
    state.configured
      ? {
          MEDIA_API_URL: "http://mediamtx:9997",
          MEDIA_RTMP_URL: "rtmp://media.test:1935",
          MEDIA_WEBRTC_URL: "https://media.test/",
          MEDIA_SECRET: SECRET,
        }
      : {}
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    })
  const fetcher: MediaFetch = async (url, init) => {
    const route = url.replace("http://mediamtx:9997", "")
    state.calls.push(`${init?.method ?? "GET"} ${route}`)
    const kick = /^\/v3\/rtmpconns\/kick\/(.+)$/.exec(route)
    if (kick && init?.method === "POST") {
      state.kicks.push(kick[1]!)
      state.live = false
      return json({})
    }
    const path = /^\/v3\/paths\/get\/(live\d+)(_hd|_sd)?$/.exec(route)
    if (!path || !state.live) return json({ error: "path not found" }, 404)
    if (path[2])
      return json({
        online: true,
        readerCount: path[2] === "_hd" ? state.hd : state.sd,
      })
    return json({
      online: true,
      source: { type: "rtmpConn", id: `conn-${path[1]}` },
      tracks2: [
        { codec: "H264", codecProps: { width: 1280, height: state.height } },
        { codec: "Opus", codecProps: { channelCount: 2 } },
      ],
    })
  }
  const service = new MediaServerService(
    { get: (name: string) => env()[name] } as unknown as ConfigService,
    fetcher
  )
  return { state, service }
}

it("rút gọn tên người bình luận thành tên gọi + chữ đầu họ và tên đệm", () => {
  expect(shortName("Ngô Thành Trung")).toBe("TrungNT")
  expect(shortName("  Đỗ   Ánh   dương ")).toBe("DươngĐA")
  expect(shortName("Nguyễn Thị Minh Khai")).toBe("KhaiNTM")
  expect(shortName("Lan")).toBe("Lan")
  expect(shortName("   ")).toBe("***")
})

describe("API livestream (S-055–S-058, C-067–C-069)", () => {
  let app: INestApplication
  let fake: FakeDb
  const tokens = new Map<bigint, string>()
  const now = Date.now()
  const media = fakeMedia()

  beforeAll(async () => {
    fake = new FakeDb()
    const created = await createShopApp(
      fake,
      [
        SellerLivestreamsController,
        ShopLivestreamsController,
        MediaAuthController,
      ],
      [
        SellerLivestreamsService,
        ShopLivestreamsService,
        LiveChatService,
        LiveStatusService,
        MediaAuthService,
        { provide: MediaServerService, useValue: media.service },
      ]
    )
    app = created.app
    tokens.set(SELLER, await created.token(SELLER, "NguoiBan"))
    tokens.set(OTHER_SELLER, await created.token(OTHER_SELLER, "NguoiBan"))
    tokens.set(BUYER_A, await created.token(BUYER_A))
    tokens.set(BUYER_B, await created.token(BUYER_B))
  })
  afterAll(async () => {
    await app?.close()
  })

  const session = (id: bigint, overrides: Row = {}) => ({
    idPhien: id,
    idCuaHang: 10n,
    tieuDe: `Phiên ${id}`,
    anhBia: `/live/${id}.jpg`,
    nguonPhat: "OBS",
    khoaPhat: `key-${id}`,
    trangThai: "DangPhat",
    idSanPhamGhim: null,
    luotXemHienTai: 5,
    luotXemCaoNhat: 8,
    soBinhLuan: 0,
    batDauLuc: new Date(now - 10 * MINUTE),
    ketThucLuc: null,
    matTinHieuLuc: null,
    createdAt: new Date(now - 20 * MINUTE),
    updatedAt: new Date(now - 10 * MINUTE),
    ...overrides,
  })

  beforeEach(() => {
    Object.assign(media.state, {
      configured: true,
      live: false,
      height: 720,
      hd: 0,
      sd: 0,
      kicks: [],
      calls: [],
    })
    fake.tables = seed(new Date(now))
    for (const store of fake.tables.cuaHang!) store.anh ??= null
    for (const user of fake.tables.nguoiDung!)
      user.hoTen = `Nguyễn Văn ${String(user.idNguoiDung)}`
    fake.tables.nguoiDung!.push({
      idNguoiDung: OTHER_SELLER,
      vaiTro: "NguoiBan",
      trangThai: "HoatDong",
      authVersion: 0,
      hoTen: "Người bán khác",
    })
    fake.tables.sanPham!.push(
      {
        idSanPham: 103n,
        maSanPham: "SP103",
        idCuaHang: 10n,
        tenSanPham: "Tủ ẩn",
        anh: null,
        trangThai: "An",
        deletedAt: null,
        moderationStatus: "DaDuyet",
      },
      {
        idSanPham: 104n,
        maSanPham: "SP104",
        idCuaHang: 10n,
        tenSanPham: "Kệ sách",
        anh: null,
        details: { imageUrls: ["/p/104.jpg"] },
        trangThai: "Hien",
        deletedAt: null,
        moderationStatus: "DaDuyet",
      }
    )
    fake.tables.bienThe!.push(
      { idBienThe: 1040n, idSanPham: 104n, gia: "300000", deletedAt: null },
      { idBienThe: 1041n, idSanPham: 104n, gia: "250000", deletedAt: null },
      { idBienThe: 1042n, idSanPham: 104n, gia: "1000", deletedAt: new Date() }
    )
    fake.tables.phienLive = []
    fake.tables.sanPhamLive = []
  })

  const base = (store: bigint = 10n) =>
    `/api/v1/seller/stores/${store}/livestreams`
  const auth = (user: bigint) => tokens.get(user)!
  const server = () => request(app.getHttpServer())
  const input = (overrides: Row = {}) => ({
    title: "Xả kho sofa",
    coverImageUrl: "/covers/live.jpg",
    source: "OBS",
    productIds: ["104", "100"],
    ...overrides,
  })
  const create = async (overrides: Row = {}) => {
    const res = await server()
      .post(base())
      .set("Authorization", auth(SELLER))
      .send(input(overrides))
      .expect(201)
    return SellerLivestreamsGetLivestreamResponse.parse(res.body)
  }

  it("yêu cầu phiên người bán và quyền sở hữu gian hàng", async () => {
    await server().get(base()).expect(401)
    await server().get(base()).set("Authorization", auth(BUYER_A)).expect(403)
    await server()
      .post(base())
      .set("Authorization", auth(OTHER_SELLER))
      .send(input())
      .expect(404)
  })

  it("S-055 tạo phiên ChuanBi với stream key riêng, mỗi gian hàng một phiên mở", async () => {
    const body = await create()
    expect(body).toMatchObject({
      title: "Xả kho sofa",
      source: "OBS",
      status: "ChuanBi",
      viewerCount: 0,
      commentCount: 0,
      startedAt: null,
      products: [
        {
          productId: "104",
          productCode: "SP104",
          imageUrl: "/p/104.jpg",
          minPrice: "250000",
        },
        { productId: "100", minPrice: "100000" },
      ],
    })
    const firstKey = fake.tables.phienLive![0]!.khoaPhat as string
    expect(firstKey).toMatch(/^[A-Za-z0-9_-]{32}$/)

    // Đã có phiên chưa kết thúc thì không tạo thêm.
    const again = await server()
      .post(base())
      .set("Authorization", auth(SELLER))
      .send(input())
      .expect(409)
    expect(again.body.error.code).toBe("LIVESTREAM_ALREADY_OPEN")

    await server()
      .post(`${base()}/${body.streamId}/end`)
      .set("Authorization", auth(SELLER))
      .expect(200)
    await create({ source: "Camera" })
    // Phiên mới có stream key khác phiên đã kết thúc.
    expect(fake.tables.phienLive![1]!.khoaPhat).not.toBe(firstKey)
  })

  it("S-055 kiểm tra đầu vào, sản phẩm và trạng thái gian hàng", async () => {
    for (const body of [
      input({ title: "   " }),
      input({ source: "Zoom" }),
      input({ coverImageUrl: "javascript:alert(1)" }),
      input({ productIds: ["104", "104"] }),
      input({ productIds: ["101"] }),
      input({ productIds: ["103"] }),
      input({
        productIds: Array.from({ length: 21 }, (_, i) => String(200 + i)),
      }),
    ])
      await server()
        .post(base())
        .set("Authorization", auth(SELLER))
        .send(body)
        .expect(400)
    const closed = await server()
      .post(base(12n))
      .set("Authorization", auth(SELLER))
      .send(input({ productIds: [] }))
      .expect(409)
    expect(closed.body.error.code).toBe("STORE_NOT_SELLING")
    expect(fake.tables.phienLive).toHaveLength(0)
  })

  it("trả 503 khi chưa cấu hình máy chủ media", async () => {
    media.state.configured = false
    const res = await server()
      .post(base())
      .set("Authorization", auth(SELLER))
      .send(input())
      .expect(503)
    expect(res.body.error.code).toBe("LIVESTREAM_UNAVAILABLE")
  })

  it("trả thông tin phát cho OBS/camera chỉ với chủ gian hàng", async () => {
    const live = await create()
    await server()
      .get(`${base()}/${live.streamId}/ingest`)
      .set("Authorization", auth(OTHER_SELLER))
      .expect(404)
    const res = await server()
      .get(`${base()}/${live.streamId}/ingest`)
      .set("Authorization", auth(SELLER))
      .expect(200)
    const key = fake.tables.phienLive![0]!.khoaPhat as string
    expect(SellerLivestreamsGetIngestResponse.parse(res.body)).toEqual({
      rtmpUrl: "rtmp://media.test:1935/",
      streamKey: `live${live.streamId}?user=anha&pass=${key}`,
      whipUrl: `https://media.test/live${live.streamId}/whip`,
      publishUser: "anha",
      publishPassword: key,
      width: 1280,
      height: 720,
      maxFramerate: 30,
      maxBitrateKbps: 3500,
    })
  })

  it("S-055 bắt đầu khi máy chủ media đã nhận luồng không quá 720p", async () => {
    const live = await create()
    const start = () =>
      server()
        .post(`${base()}/${live.streamId}/start`)
        .set("Authorization", auth(SELLER))

    const missing = await start().expect(409)
    expect(missing.body.error.code).toBe("STREAM_NOT_RECEIVED")

    media.state.live = true
    media.state.height = 1080
    const tooHigh = await start().expect(409)
    expect(tooHigh.body.error.code).toBe("STREAM_QUALITY_EXCEEDED")
    expect(media.state.kicks).toEqual([`conn-live${live.streamId}`])

    media.state.live = true
    media.state.height = 720
    media.state.hd = 2
    media.state.sd = 1
    const ok = SellerLivestreamsGetLivestreamResponse.parse(
      (await start().expect(200)).body
    )
    expect(ok).toMatchObject({
      status: "DangPhat",
      viewerCount: 3,
      peakViewerCount: 3,
    })
    expect(ok.startedAt).not.toBeNull()
    // Gọi lại khi đang phát trả phiên hiện tại.
    expect((await start().expect(200)).body.status).toBe("DangPhat")
  })

  it("S-056 thay sản phẩm và ghim, kiểm tra sản phẩm ghim thuộc danh sách", async () => {
    const live = await create()
    const put = (body: Row) =>
      server()
        .put(`${base()}/${live.streamId}/products`)
        .set("Authorization", auth(SELLER))
        .send(body)
    await put({ productIds: ["100"], pinnedProductId: "104" }).expect(400)
    await put({ productIds: ["101"] }).expect(400)
    const res = await put({
      productIds: ["100", "104"],
      pinnedProductId: "104",
    }).expect(200)
    const body = SellerLivestreamsGetLivestreamResponse.parse(res.body)
    expect(body.pinnedProductId).toBe("104")
    expect(body.products.map((p) => p.productId)).toEqual(["100", "104"])
    const cleared = await put({ productIds: [], pinnedProductId: null }).expect(
      200
    )
    expect(cleared.body).toMatchObject({ pinnedProductId: null, products: [] })
  })

  it("S-058 kết thúc: ngắt luồng đang phát, không cho thao tác tiếp", async () => {
    fake.tables.phienLive = [session(900n)]
    media.state.live = true
    const res = await server()
      .post(`${base()}/900/end`)
      .set("Authorization", auth(SELLER))
      .expect(200)
    expect(res.body).toMatchObject({ status: "DaKetThuc", viewerCount: 0 })
    expect(res.body.endedAt).not.toBeNull()
    expect(media.state.kicks).toEqual(["conn-live900"])

    for (const call of [
      server().post(`${base()}/900/end`),
      server().get(`${base()}/900/ingest`),
      server().put(`${base()}/900/products`).send({ productIds: [] }),
    ]) {
      const again = await call.set("Authorization", auth(SELLER)).expect(409)
      expect(again.body.error.code).toBe("LIVESTREAM_ENDED")
    }
  })

  it("tự kết thúc phiên khi mất tín hiệu quá 2 phút, cập nhật lượt xem khi còn phát", async () => {
    fake.tables.phienLive = [
      session(901n, { matTinHieuLuc: new Date(now - 3 * MINUTE) }),
    ]
    const res = await server()
      .get(`${base()}/901`)
      .set("Authorization", auth(SELLER))
      .expect(200)
    expect(res.body.status).toBe("DaKetThuc")

    fake.tables.phienLive.push(session(902n, { idCuaHang: 10n }))
    media.state.live = true
    media.state.hd = 9
    media.state.sd = 3
    const live = await server()
      .get(`${base()}/902`)
      .set("Authorization", auth(SELLER))
      .expect(200)
    expect(live.body).toMatchObject({
      status: "DangPhat",
      viewerCount: 12,
      peakViewerCount: 12,
    })

    // Mất tín hiệu lần đầu chỉ ghi mốc, chưa kết thúc.
    fake.tables.phienLive.push(session(903n))
    media.state.live = false
    const lost = await server()
      .get(`${base()}/903`)
      .set("Authorization", auth(SELLER))
      .expect(200)
    expect(lost.body).toMatchObject({ status: "DangPhat", viewerCount: 0 })
    const row = fake.tables.phienLive.find((item) => item.idPhien === 903n)
    expect(row?.matTinHieuLuc).toBeInstanceOf(Date)
  })

  it("liệt kê lịch sử phiên theo cursor, mới tạo trước", async () => {
    fake.tables.phienLive = [
      session(910n, {
        trangThai: "DaKetThuc",
        createdAt: new Date(now - 3 * MINUTE),
      }),
      session(911n, {
        trangThai: "DaKetThuc",
        soBinhLuan: 1,
        createdAt: new Date(now - 2 * MINUTE),
      }),
      session(912n, {
        trangThai: "ChuanBi",
        createdAt: new Date(now - MINUTE),
      }),
    ]
    const first = SellerLivestreamsListResponse.parse(
      (
        await server()
          .get(`${base()}?limit=2`)
          .set("Authorization", auth(SELLER))
          .expect(200)
      ).body
    )
    expect(first.items.map((item) => item.streamId)).toEqual(["912", "911"])
    expect(first.items[1]!.commentCount).toBe(1)
    const second = SellerLivestreamsListResponse.parse(
      (
        await server()
          .get(`${base()}?limit=2&cursor=${first.nextCursor}`)
          .set("Authorization", auth(SELLER))
          .expect(200)
      ).body
    )
    expect(second.items.map((item) => item.streamId)).toEqual(["910"])
    expect(second.nextCursor).toBeNull()
    await server()
      .get(`${base()}?cursor=abc`)
      .set("Authorization", auth(SELLER))
      .expect(400)
  })

  it("C-067/C-068 người xem chỉ thấy phiên đang phát của gian hàng công khai", async () => {
    fake.tables.phienLive = [
      session(920n, { idSanPhamGhim: 103n }),
      session(921n, { idCuaHang: 12n }),
      session(922n, { idCuaHang: 11n, trangThai: "ChuanBi" }),
    ]
    fake.tables.sanPhamLive = [
      { idPhien: 920n, idSanPham: 104n, idCuaHang: 10n, thuTu: 1 },
      { idPhien: 920n, idSanPham: 103n, idCuaHang: 10n, thuTu: 0 },
    ]
    media.state.live = true
    media.state.hd = 7
    const list = PublicLivestreamsListLivestreamsResponse.parse(
      (await server().get("/api/v1/livestreams").expect(200)).body
    )
    expect(list.items.map((item) => item.streamId)).toEqual(["920"])
    expect(list.items[0]).toMatchObject({
      viewerCount: 7,
      store: { storeId: "10", code: "CH10", name: "Shop Gỗ" },
    })
    const byStore = await server()
      .get("/api/v1/livestreams?storeId=11")
      .expect(200)
    expect(byStore.body.items).toEqual([])

    const detail = PublicLivestreamsGetLivestreamResponse.parse(
      (await server().get("/api/v1/livestreams/920").expect(200)).body
    )
    expect(detail).toMatchObject({
      status: "DangPhat",
      playback: {
        hdUrl: "https://media.test/live920_hd/whep",
        sdUrl: "https://media.test/live920_sd/whep",
      },
      // Sản phẩm ghim đã ẩn thì không hiện.
      pinnedProduct: null,
    })
    expect(detail.products.map((p) => p.productId)).toEqual(["104"])

    await server().get("/api/v1/livestreams/921").expect(404)
    await server().get("/api/v1/livestreams/922").expect(404)
    await server().get("/api/v1/livestreams/999").expect(404)
  })

  it("phiên đã kết thúc vẫn đọc được nhưng không có playback", async () => {
    fake.tables.phienLive = [
      session(930n, { trangThai: "DaKetThuc", ketThucLuc: new Date(now) }),
    ]
    const res = await server().get("/api/v1/livestreams/930").expect(200)
    expect(res.body).toMatchObject({
      status: "DaKetThuc",
      playback: null,
      viewerCount: 0,
    })
  })

  const streams: { close: () => Promise<void> }[] = []
  afterEach(async () => {
    await Promise.all(streams.splice(0).map((stream) => stream.close()))
  })

  /** Mở luồng SSE qua HTTP thật và đọc dần các sự kiện. */
  const openStream = async (path: string, user?: bigint) => {
    const http = app.getHttpServer() as import("node:http").Server
    if (!http.listening) await new Promise<void>((done) => http.listen(0, done))
    const { port } = http.address() as import("node:net").AddressInfo
    const response = await fetch(`http://127.0.0.1:${port}${path}`, {
      headers: user === undefined ? {} : { Authorization: auth(user) },
    })
    const reader = response.body!.getReader()
    const decoder = new TextDecoder()
    let text = ""
    const events = () =>
      text
        .split("\n\n")
        .filter((block) => block.includes("data:"))
        .map((block) => {
          const lines = block.split("\n")
          const type = lines.find((line) => line.startsWith("event: "))
          const data = lines.find((line) => line.startsWith("data: "))
          return {
            type: type?.slice(7) ?? "message",
            data: JSON.parse(data!.slice(6)) as Record<string, unknown>,
          }
        })
    const stream = {
      status: response.status,
      contentType: response.headers.get("content-type"),
      /** Đọc tới khi có đủ `count` sự kiện (hoặc luồng đóng). */
      async read(count: number) {
        while (events().length < count) {
          const { value, done } = await reader.read()
          if (done) break
          text += decoder.decode(value)
        }
        return events()
      },
      close: () => reader.cancel().catch(() => undefined),
    }
    streams.push(stream)
    return stream
  }

  it("C-069 bình luận: chỉ người mua, giới hạn tần suất, đẩy qua SSE, người bán ẩn được", async () => {
    fake.tables.phienLive = [session(940n)]
    media.state.live = true
    const post = (user: bigint | null, content: unknown) => {
      const call = server().post("/api/v1/livestreams/940/comments")
      if (user !== null) call.set("Authorization", auth(user))
      return call.send({ content })
    }
    await post(null, "Chào shop").expect(401)
    await post(SELLER, "Chào shop").expect(403)
    await post(BUYER_A, "   ").expect(400)
    await post(BUYER_A, "x".repeat(201)).expect(400)
    const first = await post(BUYER_A, "  Còn màu xám không?  ").expect(201)
    expect(first.body).toMatchObject({
      authorName: `${String(BUYER_A)}NV`,
      content: "Còn màu xám không?",
    })
    const fast = await post(BUYER_A, "Shop ơi").expect(429)
    expect(fast.body.error.code).toBe("TOO_MANY_REQUESTS")

    // Người mở luồng sau nhận lại bình luận gần nhất rồi tới bình luận mới.
    const viewer = await openStream("/api/v1/livestreams/940/comments/stream")
    expect(viewer.status).toBe(200)
    expect(viewer.contentType).toContain("text/event-stream")
    expect(await viewer.read(1)).toEqual([
      { type: "comment", data: first.body },
    ])
    const seller = await openStream(`${base()}/940/comments/stream`, SELLER)
    expect((await seller.read(1))[0]).toEqual({
      type: "comment",
      data: { ...first.body, hidden: false },
    })
    const second = await post(BUYER_B, "Giá bao nhiêu?").expect(201)
    expect((await viewer.read(2))[1]).toEqual({
      type: "comment",
      data: second.body,
    })

    await server()
      .post(`${base()}/940/comments/${first.body.commentId}/hide`)
      .set("Authorization", auth(SELLER))
      .expect(204)
    // Ẩn lại hoặc ID không còn trong bộ nhớ tạm vẫn thành công.
    await server()
      .post(`${base()}/940/comments/${first.body.commentId}/hide`)
      .set("Authorization", auth(SELLER))
      .expect(204)
    await server()
      .post(`${base()}/940/comments/12345/hide`)
      .set("Authorization", auth(OTHER_SELLER))
      .expect(404)
    expect((await viewer.read(3))[2]).toEqual({
      type: "hide",
      data: { commentId: first.body.commentId },
    })

    // Người xem mới không thấy bình luận đã ẩn; người bán thấy kèm cờ hidden.
    const late = await openStream("/api/v1/livestreams/940/comments/stream")
    expect(await late.read(1)).toEqual([{ type: "comment", data: second.body }])
    const lateSeller = await openStream(`${base()}/940/comments/stream`, SELLER)
    expect(
      (await lateSeller.read(2)).map((event) => event.data.hidden)
    ).toEqual([true, false])
    await Promise.all([late.close(), lateSeller.close(), seller.close()])

    // Không lưu nội dung bình luận, chỉ đếm số bình luận của phiên.
    const row = fake.tables.phienLive!.find((item) => item.idPhien === 940n)
    expect(row?.soBinhLuan).toBe(2)

    // Kết thúc phiên: người đang xem nhận end, luồng đóng; bình luận tạm bị xóa.
    await server()
      .post(`${base()}/940/end`)
      .set("Authorization", auth(SELLER))
      .expect(200)
    const closing = await viewer.read(99)
    expect(closing.at(-1)).toEqual({ type: "end", data: {} })
    const ended = await openStream("/api/v1/livestreams/940/comments/stream")
    expect(await ended.read(99)).toEqual([{ type: "end", data: {} }])
    const history = SellerLivestreamsGetLivestreamResponse.parse(
      (
        await server()
          .get(`${base()}/940`)
          .set("Authorization", auth(SELLER))
          .expect(200)
      ).body
    )
    expect(history.commentCount).toBe(2)
  })

  it("C-069 luồng bình luận: phiên chưa phát hoặc của người khác bị từ chối", async () => {
    fake.tables.phienLive = [session(945n, { trangThai: "ChuanBi" })]
    const hidden = await openStream("/api/v1/livestreams/945/comments/stream")
    expect(hidden.status).toBe(404)
    await hidden.close()
    const other = await openStream(
      `${base()}/945/comments/stream`,
      OTHER_SELLER
    )
    expect(other.status).toBe(404)
    await other.close()
    const bad = await openStream("/api/v1/livestreams/abc/comments/stream")
    expect(bad.status).toBe(400)
    await bad.close()
  })

  it("C-069 không bình luận được khi phiên đã kết thúc", async () => {
    fake.tables.phienLive = [
      session(950n, { trangThai: "DaKetThuc", ketThucLuc: new Date(now) }),
    ]
    const res = await server()
      .post("/api/v1/livestreams/950/comments")
      .set("Authorization", auth(BUYER_B))
      .send({ content: "Hết live rồi à" })
      .expect(409)
    expect(res.body.error.code).toBe("LIVESTREAM_NOT_LIVE")
  })

  describe("hook xác thực MediaMTX", () => {
    const hook = (body: Row, secret: string | null = SECRET) =>
      server()
        .post(`/api/v1/media/auth${secret === null ? "" : `?secret=${secret}`}`)
        .send({ ip: "203.0.113.5", protocol: "rtmp", ...body })

    it("từ chối khi sai hoặc thiếu secret", async () => {
      fake.tables.phienLive = [session(960n, { trangThai: "ChuanBi" })]
      const publish = {
        action: "publish",
        path: "live960",
        password: "key-960",
      }
      await hook(publish, null).expect(401)
      await hook(publish, "sai").expect(401)
      media.state.configured = false
      await hook(publish).expect(401)
    })

    it("chỉ cho phát vào luồng gốc bằng stream key của phiên chưa kết thúc", async () => {
      fake.tables.phienLive = [
        session(961n, { trangThai: "ChuanBi" }),
        session(962n, { idCuaHang: 12n, trangThai: "DaKetThuc" }),
      ]
      await hook({
        action: "publish",
        path: "live961",
        user: "anha",
        password: "key-961",
      }).expect(200)
      await hook({
        action: "publish",
        path: "live961",
        password: "key-962",
      }).expect(401)
      await hook({ action: "publish", path: "live961" }).expect(401)
      await hook({
        action: "publish",
        path: "live961_hd",
        password: "key-961",
      }).expect(401)
      await hook({
        action: "publish",
        path: "live962",
        password: "key-962",
      }).expect(401)
      await hook({
        action: "publish",
        path: "live999",
        password: "key-999",
      }).expect(401)
      await hook({
        action: "publish",
        path: "khac",
        password: "key-961",
      }).expect(401)
    })

    it("người xem chỉ đọc luồng 720p/480p của phiên đang phát ở gian hàng công khai", async () => {
      fake.tables.phienLive = [
        session(963n),
        session(964n, { trangThai: "ChuanBi" }),
        session(965n, { idCuaHang: 12n }),
      ]
      await hook({
        action: "read",
        path: "live963_hd",
        protocol: "webrtc",
      }).expect(200)
      await hook({
        action: "read",
        path: "live963_sd",
        protocol: "webrtc",
      }).expect(200)
      // Luồng gốc chỉ tài khoản chuyển mã đọc được.
      await hook({ action: "read", path: "live963" }).expect(401)
      await hook({ action: "read", path: "live964_hd" }).expect(401)
      await hook({ action: "read", path: "live965_hd" }).expect(401)
      await hook({ action: "playback", path: "live963_hd" }).expect(401)
      await hook({
        action: "read",
        path: "live963",
        user: "transcoder",
        password: SECRET,
      }).expect(200)
      await hook({
        action: "publish",
        path: "live963_sd",
        user: "transcoder",
        password: SECRET,
      }).expect(200)
      await hook({
        action: "publish",
        path: "live963_sd",
        user: "transcoder",
        password: "sai",
      }).expect(401)
    })
  })
})
