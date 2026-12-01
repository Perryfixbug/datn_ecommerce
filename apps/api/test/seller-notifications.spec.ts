import {
  SellerNotificationsGetSellerNotificationResponse,
  SellerNotificationsListSellerNotificationsResponse,
} from "../../../packages/api-contract/src/generated/shop.js"
import { SellerNotificationsController } from "../src/modules/seller-notifications/seller-notifications.controller.js"
import { SellerNotificationsService } from "../src/modules/seller-notifications/seller-notifications.service.js"
import { Table, type Row } from "./in-memory-prisma.js"
import {
  SELLER_A,
  SELLER_B,
  createSellerApp,
  ownerStores,
  storeRow,
  type TestApp,
} from "./seller-engagement-app.js"

const T0 = new Date("2026-11-27T08:00:00.000Z")
const T1 = new Date("2026-11-28T08:00:00.000Z")

const notice = (
  id: bigint,
  user: bigint,
  store: bigint | null,
  at: Date,
  target: [string, string] | null = null,
  extra: Row = {}
) => ({
  idThongBao: id,
  idNguoiDung: user,
  loai: "DonHang",
  tieuDe: `Thông báo ${id}`,
  noiDung: "Nội dung",
  daDoc: false,
  thoiGianGui: at,
  loaiDoiTuong: target?.[0] ?? null,
  doiTuongLienQuan: target?.[1] ?? null,
  idCuaHang: store,
  ...extra,
})

describe("Seller notifications HTTP (S-038–S-040)", () => {
  let t: TestApp
  let notices: Table<ReturnType<typeof notice>>
  const stores = () => ownerStores().map((store) => storeRow(store))
  const storeOf = (id: unknown) => stores().find((row) => row.idCuaHang === id)
  const reset = () => {
    notices = new Table([
      notice(1n, SELLER_A, 10n, T1, ["order", "5:10"]),
      notice(2n, SELLER_A, 11n, T1, ["order", "6:20"]),
      notice(3n, SELLER_A, null, T0, ["store", "11"], { daDoc: true }),
      notice(4n, SELLER_A, 10n, T0, ["case", "dispute:5:10"]),
      notice(5n, SELLER_B, 20n, T1, ["order", "6:20"]),
      notice(6n, SELLER_A, 10n, T0, ["case", "report:9"]),
      notice(7n, SELLER_A, 10n, new Date(Date.now() + 3_600_000)),
    ])
  }
  reset()

  beforeAll(async () => {
    t = await createSellerApp(
      [SellerNotificationsController],
      [SellerNotificationsService],
      {
        get cuaHang() {
          return new Table(stores())
        },
        get thongBao() {
          return notices
        },
        get donHangRieng() {
          return new Table(
            [
              { idDonHang: 5n, idCuaHang: 10n },
              { idDonHang: 6n, idCuaHang: 20n },
            ],
            { view: (row) => ({ cuaHang: storeOf(row.idCuaHang) }) }
          )
        },
        get tranhChap() {
          return new Table([{ idDonHang: 5n, idCuaHang: 10n }], {
            view: (row) => ({
              hoanHang: {
                donHangRieng: { cuaHang: storeOf(row.idCuaHang) },
              },
            }),
          })
        },
      }
    )
  })
  beforeEach(reset)
  afterAll(async () => t?.app.close())

  const ids = (body: { items: { id: string }[] }) =>
    body.items.map((item) => item.id)

  it("rejects anonymous callers and buyers", async () => {
    await t.anonymous().get("/api/v1/seller/notifications").expect(401)
    await t.as("buyer").get("/seller/notifications").expect(403)
    await t.as("buyer").post("/seller/notifications/read-all").expect(403)
    expect(notices.writes).toBe(0)
  })

  it("lists own notifications newest first with store filter and cursor", async () => {
    const all = await t.as("a").get("/seller/notifications").expect(200)
    expect(
      SellerNotificationsListSellerNotificationsResponse.safeParse(all.body)
        .success
    ).toBe(true)
    expect(ids(all.body)).toEqual(["7", "2", "1", "6", "4", "3"])
    expect(all.body.unreadCount).toBe(5)
    expect(all.body.items[1]).toMatchObject({ storeId: "11", read: false })
    expect(all.body.items[5]).toMatchObject({ storeId: null, read: true })
    const store = await t
      .as("a")
      .get("/seller/notifications?storeId=10&read=false")
      .expect(200)
    expect(ids(store.body)).toEqual(["7", "1", "6", "4"])
    expect(store.body.unreadCount).toBe(5)
    await t.as("a").get("/seller/notifications?storeId=20").expect(404)
    await t.as("a").get("/seller/notifications?storeId=99").expect(404)
    const first = await t
      .as("a")
      .get("/seller/notifications?limit=2")
      .expect(200)
    const next = await t
      .as("a")
      .get(
        "/seller/notifications?limit=2&cursor=" +
          encodeURIComponent(first.body.nextCursor)
      )
      .expect(200)
    expect(ids(next.body)).toEqual(["1", "6"])
    await t.as("a").get("/seller/notifications?read=no").expect(400)
    await t.as("a").get("/seller/notifications?storeId=abc").expect(400)
  })

  it("reads detail without side effects and verifies target ownership", async () => {
    const own = await t.as("a").get("/seller/notifications/1").expect(200)
    expect(
      SellerNotificationsGetSellerNotificationResponse.safeParse(own.body)
        .success
    ).toBe(true)
    expect(own.body).toMatchObject({
      read: false,
      storeId: "10",
      target: { kind: "order", id: "5:10" },
    })
    // Đích thuộc gian hàng người bán khác, hoặc hồ sơ không phải tranh chấp: ẩn target.
    expect(
      (await t.as("a").get("/seller/notifications/2").expect(200)).body.target
    ).toBeNull()
    expect(
      (await t.as("a").get("/seller/notifications/6").expect(200)).body.target
    ).toBeNull()
    expect(
      (await t.as("a").get("/seller/notifications/4").expect(200)).body.target
    ).toEqual({ kind: "case", id: "dispute:5:10", code: null, name: null })
    expect(
      (await t.as("a").get("/seller/notifications/3").expect(200)).body.target
    ).toEqual({ kind: "store", id: "11", code: null, name: null })
    expect(
      (await t.as("b").get("/seller/notifications/5").expect(200)).body.target
    ).toEqual({ kind: "order", id: "6:20", code: null, name: null })
    await t.as("a").get("/seller/notifications/5").expect(404)
    await t.as("a").get("/seller/notifications/0").expect(400)
    expect(notices.writes).toBe(0)
  })

  it("marks one notification read idempotently and never another account's", async () => {
    const first = await t
      .as("a")
      .post("/seller/notifications/1/read")
      .expect(200)
    expect(first.body).toMatchObject({ id: "1", read: true })
    await t.as("a").post("/seller/notifications/1/read").expect(200)
    await t.as("a").post("/seller/notifications/5/read").expect(404)
    expect(notices.rows.find((row) => row.idThongBao === 5n)?.daDoc).toBe(false)
  })

  it("marks all notifications sent up to now and keeps later ones unread", async () => {
    const res = await t
      .as("a")
      .post("/seller/notifications/read-all")
      .expect(200)
    expect(res.body).toEqual({ updatedCount: 4 })
    expect(notices.rows.find((row) => row.idThongBao === 7n)?.daDoc).toBe(false)
    expect(notices.rows.find((row) => row.idThongBao === 5n)?.daDoc).toBe(false)
    expect(
      (await t.as("a").post("/seller/notifications/read-all").expect(200)).body
    ).toEqual({ updatedCount: 0 })
  })
})
