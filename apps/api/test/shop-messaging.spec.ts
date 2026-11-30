import "reflect-metadata"
import { ConfigService } from "@nestjs/config"
import type { INestApplication } from "@nestjs/common"
import { Test } from "@nestjs/testing"
import request from "supertest"
import {
  ShopConversationsListConversationsResponse,
  ShopConversationsListMessagesResponse,
  ShopConversationsOpenConversationResponse,
} from "../../../packages/api-contract/src/generated/shop.js"
import { Prisma } from "../generated/prisma/client.js"
import { ApiExceptionFilter } from "../src/common/filters/api-exception.filter.js"
import { PrismaService } from "../src/infrastructure/database/prisma.service.js"
import { RedisService } from "../src/infrastructure/redis/redis.service.js"
import { AccessTokenGuard } from "../src/modules/auth/access-token.guard.js"
import { JwtService } from "../src/modules/auth/jwt.service.js"
import { nextMessageId } from "../src/modules/shop-messaging/message-id.js"
import {
  ResponseRateService,
  responseRate,
} from "../src/modules/shop-messaging/response-rate.service.js"
import { ShopMessagingController } from "../src/modules/shop-messaging/shop-messaging.controller.js"
import { ShopMessagingService } from "../src/modules/shop-messaging/shop-messaging.service.js"
import { Table, type Row } from "./in-memory-prisma.js"

const T0 = new Date("2026-11-27T08:00:00.000Z")
const T1 = new Date("2026-11-28T08:00:00.000Z")
const AUTO_TEXT = "Cảm ơn bạn, shop sẽ trả lời sớm."

const storeFixture = () => [
  {
    idCuaHang: 10n,
    maShop: "CH10",
    tenShop: "Gỗ Việt",
    anh: "/stores/10.jpg",
    trangThai: "HoatDong",
    trangThaiXacMinh: "DaXacMinh",
    cauHinhTraLoiTuDong: { batTuDong: true, noiDung: AUTO_TEXT },
  },
  {
    idCuaHang: 11n,
    maShop: "CH11",
    tenShop: "Nhà Xinh",
    anh: null,
    trangThai: "HoatDong",
    trangThaiXacMinh: "DaXacMinh",
    cauHinhTraLoiTuDong: null,
  },
  {
    idCuaHang: 12n,
    maShop: "CH12",
    tenShop: "Bị khóa",
    anh: null,
    trangThai: "BiKhoa",
    trangThaiXacMinh: "DaXacMinh",
    cauHinhTraLoiTuDong: null,
  },
  {
    idCuaHang: 13n,
    maShop: "CH13",
    tenShop: "Tạm đóng",
    anh: null,
    trangThai: "TamDong",
    trangThaiXacMinh: "DaXacMinh",
    cauHinhTraLoiTuDong: null,
  },
]
const conversation = (buyer: bigint, store: bigint, at: Date) => ({
  idNguoiMua: buyer,
  idCuaHang: store,
  thoiGianTinCuoi: at as Date | null,
  thoiGianTuDongCuoi: null as Date | null,
  createdAt: at,
  updatedAt: at,
})
const message = (
  id: bigint,
  buyer: bigint,
  store: bigint,
  benGui: string,
  extra: Row = {}
) => ({
  idTinNhan: id,
  idNguoiMua: buyer,
  idCuaHang: store,
  noiDung: `Tin ${id}`,
  thoiGian: T1,
  benGui,
  daDoc: false,
  tuDong: false,
  ...extra,
})

describe("Shop messaging HTTP (C-046–C-050)", () => {
  let app: INestApplication
  const tokens: Record<string, string> = {}
  let stores = storeFixture()
  let messages: Table<ReturnType<typeof message>>
  let conversations: Table<ReturnType<typeof conversation>>
  const storeOf = (id: unknown) => stores.find((row) => row.idCuaHang === id)
  const reset = () => {
    stores = storeFixture()
    messages = new Table(
      [
        message(1000n, 2n, 10n, "NguoiMua", { daDoc: true }),
        message(1001n, 2n, 10n, "CuaHang"),
        message(1002n, 2n, 11n, "NguoiMua"),
        message(1003n, 3n, 10n, "CuaHang"),
      ],
      { key: ["idTinNhan"] }
    )
    conversations = new Table(
      [
        conversation(2n, 10n, T1),
        conversation(2n, 11n, T1),
        conversation(2n, 12n, T0),
        conversation(3n, 10n, T1),
      ],
      {
        key: ["idNguoiMua", "idCuaHang"],
        view: (row) => {
          const own = messages.rows
            .filter(
              (item) =>
                item.idNguoiMua === row.idNguoiMua &&
                item.idCuaHang === row.idCuaHang
            )
            .sort((a, b) => Number(b.idTinNhan - a.idTinNhan))
          return {
            cuaHang: storeOf(row.idCuaHang),
            danhSachTinNhan: own,
            _count: {
              danhSachTinNhan: own.filter(
                (item) => item.benGui === "CuaHang" && !item.daDoc
              ).length,
            },
          }
        },
      }
    )
  }
  reset()
  const db = {
    nguoiDung: {
      findUnique: async ({ where }: { where: { idNguoiDung: bigint } }) => ({
        trangThai: "HoatDong",
        authVersion: 0,
        vaiTro: where.idNguoiDung === 7n ? "NguoiBan" : "NguoiMua",
      }),
    },
    get cuocTroChuyen() {
      return conversations
    },
    get tinNhan() {
      return messages
    },
    get cuaHang() {
      return new Table(stores)
    },
    get sanPham() {
      return new Table(
        [
          {
            idSanPham: 100n,
            idCuaHang: 11n,
            tenSanPham: "Ghế gỗ",
            anh: "/p/100.jpg",
            trangThai: "Hien",
            moderationStatus: "DaDuyet",
            deletedAt: null,
            danhSachBienThe: [
              { gia: new Prisma.Decimal("1500000") },
              { gia: new Prisma.Decimal("990000") },
            ],
          },
          {
            idSanPham: 101n,
            idCuaHang: 13n,
            tenSanPham: "Bàn",
            anh: null,
            trangThai: "Hien",
            moderationStatus: "DaDuyet",
            deletedAt: null,
            danhSachBienThe: [],
          },
        ],
        { view: (row) => ({ cuaHang: storeOf(row.idCuaHang) }) }
      )
    },
    $transaction: async (work: (tx: unknown) => Promise<unknown>) => work(db),
  }

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ShopMessagingController],
      providers: [
        ShopMessagingService,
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
      ["seller", "7", "NguoiBan"],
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

  const as = (who: string) => ({
    get: (path: string) =>
      request(app.getHttpServer())
        .get("/api/v1/conversations" + path)
        .auth(tokens[who]!, { type: "bearer" }),
    post: (path: string, body?: object) =>
      request(app.getHttpServer())
        .post("/api/v1/conversations" + path)
        .auth(tokens[who]!, { type: "bearer" })
        .send(body),
  })
  const ids = (body: { items: { conversationId: string }[] }) =>
    body.items.map((item) => item.conversationId)

  it("rejects anonymous callers and non-buyers", async () => {
    await request(app.getHttpServer()).get("/api/v1/conversations").expect(401)
    await as("seller").get("").expect(403)
    await as("seller").post("/2:10/messages", { content: "Hi" }).expect(403)
    expect(messages.writes).toBe(0)
  })

  it("lists only own conversations by latest activity with unread filter and cursor", async () => {
    const all = await as("a").get("").expect(200)
    expect(
      ShopConversationsListConversationsResponse.safeParse(all.body).success
    ).toBe(true)
    expect(ids(all.body)).toEqual(["2:11", "2:10", "2:12"])
    expect(all.body.unreadConversationCount).toBe(1)
    expect(all.body.items[1]).toMatchObject({
      store: {
        storeId: "10",
        code: "CH10",
        name: "Gỗ Việt",
        imageUrl: "/stores/10.jpg",
      },
      lastMessage: { content: "Tin 1001", sender: "CuaHang" },
      unreadCount: 1,
    })
    const unread = await as("a").get("?unread=true").expect(200)
    expect(ids(unread.body)).toEqual(["2:10"])
    const first = await as("a").get("?limit=1").expect(200)
    expect(first.body.nextCursor).toBe("2026-11-28T08:00:00.000Z|2:11")
    const second = await as("a")
      .get("?limit=1&cursor=" + encodeURIComponent(first.body.nextCursor))
      .expect(200)
    expect(ids(second.body)).toEqual(["2:10"])
    await as("a").get("?unread=yes").expect(400)
    await as("a").get("?limit=0").expect(400)
  })

  it("opens or reuses a conversation from a public store or product", async () => {
    const reused = await as("a").post("", { storeId: "11" }).expect(200)
    expect(
      ShopConversationsOpenConversationResponse.safeParse(reused.body).success
    ).toBe(true)
    expect(reused.body).toMatchObject({
      conversation: { conversationId: "2:11" },
      product: null,
    })
    const fromProduct = await as("a").post("", { productId: "100" }).expect(200)
    expect(fromProduct.body).toMatchObject({
      conversation: { conversationId: "2:11" },
      product: { productId: "100", name: "Ghế gỗ", price: "990000" },
    })
    const created = await as("b").post("", { storeId: "11" }).expect(201)
    expect(created.body.conversation).toMatchObject({
      conversationId: "3:11",
      lastMessage: null,
      unreadCount: 0,
    })
    await as("b").post("", { storeId: "11" }).expect(200)
    expect(
      conversations.rows.filter(
        (row) => row.idNguoiMua === 3n && row.idCuaHang === 11n
      )
    ).toHaveLength(1)
    await as("a").post("", { storeId: "13" }).expect(404)
    await as("a").post("", { storeId: "12" }).expect(404)
    await as("a").post("", { productId: "101" }).expect(404)
    await as("a").post("", { storeId: "11", productId: "100" }).expect(400)
    await as("a").post("", {}).expect(400)
    await as("a").post("", { storeId: "11", extra: 1 }).expect(400)
  })

  it("lists messages newest first without changing read state and hides other buyers' conversations", async () => {
    const page = await as("a").get("/2:10/messages").expect(200)
    expect(
      ShopConversationsListMessagesResponse.safeParse(page.body).success
    ).toBe(true)
    expect(
      page.body.items.map((item: { messageId: string }) => item.messageId)
    ).toEqual(["1001", "1000"])
    expect(page.body.items[0]).toMatchObject({ read: false, automatic: false })
    const older = await as("a")
      .get("/2:10/messages?limit=1&cursor=1001")
      .expect(200)
    expect(older.body.items[0].messageId).toBe("1000")
    expect(older.body.nextCursor).toBeNull()
    await as("a").get("/3:10/messages").expect(404)
    await as("a").get("/2:99/messages").expect(404)
    await as("a").get("/abc/messages").expect(400)
    expect(messages.writes).toBe(0)
  })

  it("marks only the store's messages read and is idempotent", async () => {
    expect((await as("a").post("/2:10/read").expect(200)).body).toEqual({
      updatedCount: 1,
    })
    expect((await as("a").post("/2:10/read").expect(200)).body).toEqual({
      updatedCount: 0,
    })
    await as("a").post("/3:10/read").expect(404)
    expect(messages.rows.find((row) => row.idTinNhan === 1003n)?.daDoc).toBe(
      false
    )
  })

  it("sends a message and adds at most one automatic reply per 24 hours", async () => {
    const sent = await as("a")
      .post("/2:10/messages", { content: "  Còn hàng không?  " })
      .expect(201)
    expect(sent.body).toMatchObject({
      sender: "NguoiMua",
      content: "Còn hàng không?",
      automatic: false,
      read: false,
    })
    const auto = messages.rows.filter((row) => row.tuDong)
    expect(auto).toHaveLength(1)
    expect(auto[0]).toMatchObject({ benGui: "CuaHang", noiDung: AUTO_TEXT })
    expect(auto[0]!.idTinNhan > BigInt(sent.body.messageId)).toBe(true)
    const row = conversations.rows.find(
      (item) => item.idNguoiMua === 2n && item.idCuaHang === 10n
    )!
    expect(row.thoiGianTuDongCuoi).toBeInstanceOf(Date)
    expect(row.thoiGianTinCuoi!.getTime()).toBeGreaterThan(T1.getTime())

    await as("a").post("/2:10/messages", { content: "Alo" }).expect(201)
    expect(messages.rows.filter((item) => item.tuDong)).toHaveLength(1)

    row.thoiGianTuDongCuoi = new Date(Date.now() - 25 * 60 * 60 * 1000)
    await as("a").post("/2:10/messages", { content: "Shop ơi" }).expect(201)
    expect(messages.rows.filter((item) => item.tuDong)).toHaveLength(2)

    await as("a").post("/2:11/messages", { content: "Hỏi giá" }).expect(201)
    expect(messages.rows.filter((item) => item.tuDong)).toHaveLength(2)
  })

  it("rejects sending to locked stores, foreign conversations and blank content without writing", async () => {
    const before = messages.rows.length
    const locked = await as("a")
      .post("/2:12/messages", { content: "Xin chào" })
      .expect(409)
    expect(locked.body.error.code).toBe("STORE_UNAVAILABLE")
    await as("a").post("/3:10/messages", { content: "Xin chào" }).expect(404)
    await as("a").post("/2:10/messages", { content: "   " }).expect(400)
    await as("a")
      .post("/2:10/messages", { content: "x".repeat(2001) })
      .expect(400)
    expect(messages.rows.length).toBe(before)
  })
})

describe("R-02 response rate", () => {
  it("rounds to whole percent and returns null without buyer conversations", () => {
    expect(responseRate(0, 0)).toBeNull()
    expect(responseRate(2, 3)).toBe(67)
    expect(responseRate(3, 3)).toBe(100)
  })

  it("maps aggregated rows per store and defaults missing stores to null", async () => {
    const service = new ResponseRateService({
      $queryRaw: async () => [{ storeId: 10n, asked: 4, answered: 3 }],
    } as unknown as PrismaService)
    const rates = await service.forStores([10n, 11n])
    expect(rates.get("10")).toBe(75)
    expect(rates.get("11")).toBeNull()
    expect(
      await new ResponseRateService({} as PrismaService).forStores([])
    ).toEqual(new Map())
  })

  it("issues strictly increasing message IDs", () => {
    const first = nextMessageId(1_800_000_000_000)
    const second = nextMessageId(1_800_000_000_000)
    expect(second > first).toBe(true)
  })
})
