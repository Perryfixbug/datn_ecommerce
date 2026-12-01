import {
  SellerAutoReplyGetAutoReplyResponse,
  SellerConversationsListSellerConversationsResponse,
  SellerConversationsListSellerMessagesResponse,
} from "../../../packages/api-contract/src/generated/shop.js"
import {
  SellerAutoReplyController,
  SellerConversationsController,
} from "../src/modules/seller-messaging/seller-messaging.controller.js"
import { SellerMessagingService } from "../src/modules/seller-messaging/seller-messaging.service.js"
import { ResponseRateService } from "../src/modules/shop-messaging/response-rate.service.js"
import { Table, type Row } from "./in-memory-prisma.js"
import {
  createSellerApp,
  ownerStores,
  storeRow,
  type TestApp,
} from "./seller-engagement-app.js"

const T0 = new Date("2026-11-27T08:00:00.000Z")
const T1 = new Date("2026-11-28T08:00:00.000Z")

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

describe("Seller messaging HTTP (S-034–S-037)", () => {
  let t: TestApp
  let messages: Table<ReturnType<typeof message>>
  let conversations: Table<ReturnType<typeof conversation>>
  let autoReplies: Table<Row>
  let storeStatus: Record<string, string>
  const rateCalls: bigint[] = []
  const reset = () => {
    storeStatus = {}
    rateCalls.length = 0
    messages = new Table(
      [
        message(1000n, 2n, 10n, "NguoiMua", { daDoc: true }),
        message(1001n, 2n, 10n, "CuaHang"),
        message(1002n, 3n, 10n, "NguoiMua"),
        message(1003n, 4n, 10n, "NguoiMua", { thoiGian: T0 }),
        message(1004n, 2n, 20n, "NguoiMua"),
      ],
      { key: ["idTinNhan"] }
    )
    conversations = new Table(
      [
        conversation(2n, 10n, T1),
        conversation(3n, 10n, T1),
        conversation(4n, 10n, T0),
        // Người mua 5 mở hội thoại nhưng chưa nhắn: ẩn khỏi danh sách người bán.
        conversation(5n, 10n, T1),
        conversation(2n, 20n, T1),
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
            nguoiMua: {
              anhDaiDien:
                row.idNguoiMua === 2n ? "https://cdn.test/avatar-2.jpg" : null,
              nguoiDung: { hoTen: `Người mua ${row.idNguoiMua}` },
            },
            danhSachTinNhan: own,
            _count: {
              danhSachTinNhan: own.filter(
                (item) => item.benGui === "NguoiMua" && !item.daDoc
              ).length,
            },
          }
        },
      }
    )
    autoReplies = new Table<Row>([], { key: ["idCuaHang"] })
  }
  reset()

  beforeAll(async () => {
    t = await createSellerApp(
      [SellerConversationsController, SellerAutoReplyController],
      [
        SellerMessagingService,
        {
          provide: ResponseRateService,
          useValue: {
            forStore: async (store: bigint) => {
              rateCalls.push(store)
              return 67
            },
          },
        },
      ],
      {
        get cuaHang() {
          return new Table(
            ownerStores().map((store) =>
              storeRow(store, storeStatus[String(store.idCuaHang)])
            )
          )
        },
        get cuocTroChuyen() {
          return conversations
        },
        get tinNhan() {
          return messages
        },
        get cauHinhTraLoiTuDong() {
          return autoReplies
        },
      }
    )
  })
  beforeEach(reset)
  afterAll(async () => t?.app.close())

  const base = "/seller/stores/10/conversations"
  const ids = (body: { items: { conversationId: string }[] }) =>
    body.items.map((item) => item.conversationId)

  it("rejects anonymous callers, buyers and stores of other sellers", async () => {
    await t
      .anonymous()
      .get("/api/v1" + base)
      .expect(401)
    await t.as("buyer").get(base).expect(403)
    await t.as("b").get(base).expect(404)
    await t
      .as("b")
      .get(base + "/2:10/messages")
      .expect(404)
    await t
      .as("b")
      .post(base + "/2:10/read")
      .expect(404)
    await t
      .as("b")
      .post(base + "/2:10/messages", { content: "Hi" })
      .expect(404)
    await t.as("b").get("/seller/stores/10/auto-reply").expect(404)
    await t
      .as("b")
      .put("/seller/stores/10/auto-reply", { enabled: false })
      .expect(404)
    expect(messages.writes + autoReplies.writes).toBe(0)
  })

  it("lists store conversations with messages, unread counts and response rate", async () => {
    const res = await t.as("a").get(base).expect(200)
    expect(
      SellerConversationsListSellerConversationsResponse.safeParse(res.body)
        .success
    ).toBe(true)
    expect(ids(res.body)).toEqual(["3:10", "2:10", "4:10"])
    expect(res.body).toMatchObject({
      unreadConversationCount: 2,
      responseRate: 67,
    })
    expect(rateCalls).toEqual([10n])
    expect(res.body.items[1]).toMatchObject({
      buyer: {
        name: "Người mua 2",
        avatarUrl: "https://cdn.test/avatar-2.jpg",
      },
      lastMessage: { content: "Tin 1001", sender: "CuaHang" },
      unreadCount: 0,
    })
    const unread = await t
      .as("a")
      .get(base + "?unread=true")
      .expect(200)
    expect(ids(unread.body)).toEqual(["3:10", "4:10"])
    const first = await t
      .as("a")
      .get(base + "?limit=1")
      .expect(200)
    expect(first.body.nextCursor).toBe("2026-11-28T08:00:00.000Z|3:10")
    const second = await t
      .as("a")
      .get(
        base + "?limit=1&cursor=" + encodeURIComponent(first.body.nextCursor)
      )
      .expect(200)
    expect(ids(second.body)).toEqual(["2:10"])
    await t
      .as("a")
      .get(base + "?unread=yes")
      .expect(400)
    await t
      .as("a")
      .get(base + "?limit=0")
      .expect(400)
  })

  it("lists messages without side effects and marks only buyer messages read", async () => {
    const page = await t
      .as("a")
      .get(base + "/2:10/messages")
      .expect(200)
    expect(
      SellerConversationsListSellerMessagesResponse.safeParse(page.body).success
    ).toBe(true)
    expect(
      page.body.items.map((item: { messageId: string }) => item.messageId)
    ).toEqual(["1001", "1000"])
    expect(messages.writes).toBe(0)
    await t
      .as("a")
      .get(base + "/2:20/messages")
      .expect(404)
    await t
      .as("a")
      .get(base + "/9:10/messages")
      .expect(404)
    await t
      .as("a")
      .get(base + "/abc/messages")
      .expect(400)

    expect(
      (
        await t
          .as("a")
          .post(base + "/3:10/read")
          .expect(200)
      ).body
    ).toEqual({ updatedCount: 1 })
    expect(
      (
        await t
          .as("a")
          .post(base + "/3:10/read")
          .expect(200)
      ).body
    ).toEqual({ updatedCount: 0 })
    // Tin shop gửi cho người mua 2 vẫn chưa đọc phía người mua.
    expect(messages.rows.find((row) => row.idTinNhan === 1001n)?.daDoc).toBe(
      false
    )
    await t
      .as("a")
      .post(base + "/2:20/read")
      .expect(404)
    expect(messages.rows.find((row) => row.idTinNhan === 1004n)?.daDoc).toBe(
      false
    )
  })

  it("sends a real store message and updates conversation order", async () => {
    const sent = await t
      .as("a")
      .post(base + "/4:10/messages", { content: "  Shop còn hàng  " })
      .expect(201)
    expect(sent.body).toMatchObject({
      sender: "CuaHang",
      content: "Shop còn hàng",
      automatic: false,
      read: false,
    })
    const row = conversations.rows.find(
      (item) => item.idNguoiMua === 4n && item.idCuaHang === 10n
    )!
    expect(row.thoiGianTinCuoi!.getTime()).toBeGreaterThan(T1.getTime())
    const list = await t.as("a").get(base).expect(200)
    expect(ids(list.body)[0]).toBe("4:10")
  })

  it("rejects sending from locked stores, foreign conversations and blank content", async () => {
    const before = messages.rows.length
    storeStatus["10"] = "BiKhoa"
    const locked = await t
      .as("a")
      .post(base + "/2:10/messages", { content: "Xin chào" })
      .expect(409)
    expect(locked.body.error.code).toBe("STORE_LOCKED")
    storeStatus = {}
    await t
      .as("a")
      .post(base + "/9:10/messages", { content: "Hi" })
      .expect(404)
    await t
      .as("a")
      .post(base + "/2:20/messages", { content: "Hi" })
      .expect(404)
    await t
      .as("a")
      .post(base + "/2:10/messages", { content: "   " })
      .expect(400)
    await t
      .as("a")
      .post(base + "/2:10/messages", { content: "x".repeat(2001) })
      .expect(400)
    expect(messages.rows.length).toBe(before)
  })

  it("reads and replaces the auto-reply configuration per store", async () => {
    const empty = await t
      .as("a")
      .get("/seller/stores/10/auto-reply")
      .expect(200)
    expect(
      SellerAutoReplyGetAutoReplyResponse.safeParse(empty.body).success
    ).toBe(true)
    expect(empty.body).toEqual({
      storeId: "10",
      enabled: false,
      message: null,
      updatedAt: null,
    })
    await t
      .as("a")
      .put("/seller/stores/10/auto-reply", { enabled: true })
      .expect(400)
    await t
      .as("a")
      .put("/seller/stores/10/auto-reply", { enabled: true, message: "  " })
      .expect(400)
    await t
      .as("a")
      .put("/seller/stores/10/auto-reply", { enabled: "true", message: "Hi" })
      .expect(400)
    expect(autoReplies.writes).toBe(0)

    const on = await t
      .as("a")
      .put("/seller/stores/10/auto-reply", {
        enabled: true,
        message: "Cảm ơn bạn",
      })
      .expect(200)
    expect(on.body).toMatchObject({ enabled: true, message: "Cảm ơn bạn" })
    const repeat = await t
      .as("a")
      .put("/seller/stores/10/auto-reply", {
        enabled: true,
        message: "Cảm ơn bạn",
      })
      .expect(200)
    expect(repeat.body).toEqual(on.body)
    expect(autoReplies.writes).toBe(1)

    const off = await t
      .as("a")
      .put("/seller/stores/10/auto-reply", { enabled: false })
      .expect(200)
    expect(off.body).toMatchObject({ enabled: false, message: "Cảm ơn bạn" })
    expect(
      (await t.as("a").get("/seller/stores/10/auto-reply").expect(200)).body
    ).toMatchObject({ enabled: false, message: "Cảm ơn bạn" })
    expect(
      (await t.as("a").get("/seller/stores/11/auto-reply").expect(200)).body
    ).toMatchObject({ storeId: "11", enabled: false, message: null })
  })
})
