import "reflect-metadata"
import { ConfigService } from "@nestjs/config"
import type { INestApplication } from "@nestjs/common"
import { Test } from "@nestjs/testing"
import request from "supertest"
import {
  ShopNotificationsGetNotificationResponse,
  ShopNotificationsListNotificationsResponse,
  ShopNotificationsMarkAllNotificationsReadResponse,
} from "../../../packages/api-contract/src/generated/shop.js"
import { ApiExceptionFilter } from "../src/common/filters/api-exception.filter.js"
import { PrismaService } from "../src/infrastructure/database/prisma.service.js"
import { RedisService } from "../src/infrastructure/redis/redis.service.js"
import { AccessTokenGuard } from "../src/modules/auth/access-token.guard.js"
import { JwtService } from "../src/modules/auth/jwt.service.js"
import { NotificationWriter } from "../src/modules/shop-notifications/notification-writer.service.js"
import { ShopNotificationsController } from "../src/modules/shop-notifications/shop-notifications.controller.js"
import { ShopNotificationsService } from "../src/modules/shop-notifications/shop-notifications.service.js"
import { Table, type Row } from "./in-memory-prisma.js"

const sentAt = new Date("2026-11-28T09:00:00.000Z")
const notification = (id: bigint, user: bigint, extra: Row = {}) => ({
  idThongBao: id,
  idNguoiDung: user,
  loai: "HeThong",
  tieuDe: "Tiêu đề " + id,
  noiDung: "Nội dung " + id,
  daDoc: false,
  thoiGianGui: sentAt,
  doiTuongLienQuan: null as string | null,
  loaiDoiTuong: null as string | null,
  idCuaHang: null as bigint | null,
  ...extra,
})
const fixture = () => [
  notification(5n, 2n, {
    loai: "DonHang",
    doiTuongLienQuan: "500:10",
    loaiDoiTuong: "order",
  }),
  notification(4n, 2n, {
    loai: "DonHang",
    // Đơn của người mua khác: không được trả đích điều hướng.
    doiTuongLienQuan: "600:10",
    loaiDoiTuong: "order",
  }),
  notification(3n, 2n, {
    daDoc: true,
    thoiGianGui: new Date("2026-11-27T09:00:00.000Z"),
    doiTuongLienQuan: "2:10",
    loaiDoiTuong: "conversation",
  }),
  // Đến sau mốc bắt đầu read-all, phải giữ chưa đọc.
  notification(6n, 2n, { thoiGianGui: new Date("2099-01-01T00:00:00.000Z") }),
  notification(9n, 3n, { tieuDe: "Riêng của B" }),
  // Đích có mã công khai: sản phẩm, gian hàng ẩn và khiếu nại (đã đọc, cũ hơn).
  notification(8n, 2n, {
    daDoc: true,
    thoiGianGui: new Date("2026-11-26T09:00:00.000Z"),
    doiTuongLienQuan: "100",
    loaiDoiTuong: "product",
  }),
  notification(7n, 2n, {
    daDoc: true,
    thoiGianGui: new Date("2026-11-26T09:00:00.000Z"),
    doiTuongLienQuan: "11",
    loaiDoiTuong: "store",
  }),
  notification(2n, 2n, {
    daDoc: true,
    thoiGianGui: new Date("2026-11-26T09:00:00.000Z"),
    doiTuongLienQuan: "complaint:41",
    loaiDoiTuong: "case",
  }),
]
const publicStore = { trangThai: "HoatDong", trangThaiXacMinh: "DaXacMinh" }
const complaint = (
  idKhieuNai: bigint,
  idNguoiGui: bigint,
  thoiGianGui: string
) => ({
  idKhieuNai,
  idNguoiGui,
  idDonHang: 500n,
  idCuaHang: 10n,
  thoiGianGui: new Date(thoiGianGui),
  donHang: { maDonHang: "DH500" },
  donHangRieng: { maDonHangRieng: "DS500" },
})

describe("Shop notifications HTTP (C-051–C-053)", () => {
  let app: INestApplication
  const tokens: Record<string, string> = {}
  let notifications = new Table(fixture())
  const orders = new Table([
    {
      idDonHang: 500n,
      idCuaHang: 10n,
      maDonHangRieng: "DS500",
      donHang: { idNguoiMua: 2n },
    },
    {
      idDonHang: 600n,
      idCuaHang: 10n,
      maDonHangRieng: "DS600",
      donHang: { idNguoiMua: 3n },
    },
  ])
  const conversations = new Table([
    {
      idNguoiMua: 2n,
      idCuaHang: 10n,
      cuaHang: { maShop: "CH10", tenShop: "Gỗ Việt" },
    },
  ])
  const empty = () => new Table<Row>([])
  const db = {
    nguoiDung: {
      findUnique: async ({ where }: { where: { idNguoiDung: bigint } }) => ({
        trangThai: "HoatDong",
        authVersion: 0,
        vaiTro: where.idNguoiDung === 7n ? "NguoiBan" : "NguoiMua",
      }),
    },
    get thongBao() {
      return notifications
    },
    donHangRieng: orders,
    cuocTroChuyen: conversations,
    hoanHang: empty(),
    danhGia: empty(),
    danhGiaCuaHang: empty(),
    // Khiếu nại 39 của người mua khác không được tính vào thứ tự của người mua A.
    khieuNai: new Table([
      complaint(39n, 3n, "2026-11-20T00:00:00.000Z"),
      complaint(40n, 2n, "2026-11-21T00:00:00.000Z"),
      complaint(41n, 2n, "2026-11-22T00:00:00.000Z"),
    ]),
    baoCao: empty(),
    tranhChap: empty(),
    giaoDichVi: empty(),
    sanPham: new Table([
      {
        idSanPham: 100n,
        maSanPham: "SP100",
        tenSanPham: "Ghế gỗ",
        trangThai: "Hien",
        moderationStatus: "DaDuyet",
        deletedAt: null,
        cuaHang: publicStore,
      },
    ]),
    cuaHang: new Table([
      {
        idCuaHang: 11n,
        maShop: "CH11",
        tenShop: "Tạm đóng",
        trangThai: "TamDong",
      },
    ]),
    $transaction: async (work: (tx: unknown) => Promise<unknown>) => work(db),
  }

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ShopNotificationsController],
      providers: [
        ShopNotificationsService,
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
      ["seller", "7", "NguoiBan"],
    ] as const)
      tokens[name] = await jwt.signAccessToken({
        id,
        role,
        name,
        email: `${name}@example.test`,
      })
  })
  beforeEach(() => {
    notifications = new Table(fixture())
  })
  afterAll(async () => {
    await app?.close()
  })

  const http = () => request(app.getHttpServer())
  const unread = (id: bigint) =>
    notifications.rows.find((row) => row.idThongBao === id)?.daDoc === false

  it("rejects anonymous callers and non-buyers", async () => {
    await http().get("/api/v1/notifications").expect(401)
    await http()
      .get("/api/v1/notifications")
      .auth(tokens.seller!, { type: "bearer" })
      .expect(403)
    await http()
      .post("/api/v1/notifications/read-all")
      .auth(tokens.seller!, { type: "bearer" })
      .expect(403)
    expect(notifications.writes).toBe(0)
  })

  it("lists only own notifications with cursor, read filter and unreadCount", async () => {
    const first = await http()
      .get("/api/v1/notifications")
      .query({ limit: "2" })
      .auth(tokens.a!, { type: "bearer" })
      .expect(200)
    expect(
      ShopNotificationsListNotificationsResponse.safeParse(first.body).success
    ).toBe(true)
    expect(first.body.items.map((item: { id: string }) => item.id)).toEqual([
      "6",
      "5",
    ])
    expect(first.body.unreadCount).toBe(3)
    expect(first.body.nextCursor).toBe("2026-11-28T09:00:00.000Z|5")
    const second = await http()
      .get("/api/v1/notifications")
      .query({ limit: "2", cursor: first.body.nextCursor })
      .auth(tokens.a!, { type: "bearer" })
      .expect(200)
    expect(second.body.items.map((item: { id: string }) => item.id)).toEqual([
      "4",
      "3",
    ])
    const onlyUnread = await http()
      .get("/api/v1/notifications")
      .query({ read: "false" })
      .auth(tokens.a!, { type: "bearer" })
      .expect(200)
    expect(
      onlyUnread.body.items.map((item: { id: string }) => item.id)
    ).toEqual(["6", "5", "4"])
    const b = await http()
      .get("/api/v1/notifications")
      .auth(tokens.b!, { type: "bearer" })
      .expect(200)
    expect(b.body.items.map((item: { id: string }) => item.id)).toEqual(["9"])
  })

  it("rejects invalid query values and IDs", async () => {
    for (const query of [
      { limit: "0" },
      { limit: "1.5" },
      { read: "maybe" },
      { cursor: "x" },
    ])
      await http()
        .get("/api/v1/notifications")
        .query(query)
        .auth(tokens.a!, { type: "bearer" })
        .expect(400)
    await http()
      .get("/api/v1/notifications/0")
      .auth(tokens.a!, { type: "bearer" })
      .expect(400)
    await http()
      .get("/api/v1/notifications/9223372036854775808")
      .auth(tokens.a!, { type: "bearer" })
      .expect(400)
  })

  it("reads detail without side effects and returns target only when the buyer may view it", async () => {
    const owned = await http()
      .get("/api/v1/notifications/5")
      .auth(tokens.a!, { type: "bearer" })
      .expect(200)
    expect(
      ShopNotificationsGetNotificationResponse.safeParse(owned.body).success
    ).toBe(true)
    expect(owned.body).toMatchObject({
      id: "5",
      read: false,
      target: { kind: "order", id: "500:10", code: "DS500", name: null },
    })
    expect(unread(5n)).toBe(true)
    const foreign = await http()
      .get("/api/v1/notifications/4")
      .auth(tokens.a!, { type: "bearer" })
      .expect(200)
    expect(foreign.body.target).toBeNull()
    const conversation = await http()
      .get("/api/v1/notifications/3")
      .auth(tokens.a!, { type: "bearer" })
      .expect(200)
    expect(conversation.body.target).toEqual({
      kind: "conversation",
      id: "2:10",
      code: "CH10",
      name: "Gỗ Việt",
    })
    const target = async (id: string) => {
      const { body } = await http()
        .get("/api/v1/notifications/" + id)
        .auth(tokens.a!, { type: "bearer" })
        .expect(200)
      expect(
        ShopNotificationsGetNotificationResponse.safeParse(body).success
      ).toBe(true)
      return body.target
    }
    expect(await target("8")).toEqual({
      kind: "product",
      id: "100",
      code: "SP100",
      name: "Ghế gỗ",
    })
    // Gian hàng không công khai: không trả đích, kể cả mã.
    expect(await target("7")).toBeNull()
    // Khiếu nại thứ hai của người mua A trên đơn shop DS500.
    expect(await target("2")).toEqual({
      kind: "case",
      id: "complaint:41",
      code: "DS500-2",
      name: null,
    })
    await http()
      .get("/api/v1/notifications/9")
      .auth(tokens.a!, { type: "bearer" })
      .expect(404)
    expect(notifications.writes).toBe(0)
  })

  it("marks one own notification read idempotently and cannot touch another buyer's", async () => {
    const first = await http()
      .post("/api/v1/notifications/5/read")
      .auth(tokens.a!, { type: "bearer" })
      .expect(200)
    expect(first.body).toMatchObject({ id: "5", read: true })
    await http()
      .post("/api/v1/notifications/5/read")
      .auth(tokens.a!, { type: "bearer" })
      .expect(200)
    await http()
      .post("/api/v1/notifications/9/read")
      .auth(tokens.a!, { type: "bearer" })
      .expect(404)
    expect(unread(9n)).toBe(true)
  })

  it("marks all own notifications sent before the request and is idempotent", async () => {
    const first = await http()
      .post("/api/v1/notifications/read-all")
      .auth(tokens.a!, { type: "bearer" })
      .expect(200)
    expect(
      ShopNotificationsMarkAllNotificationsReadResponse.safeParse(first.body)
        .success
    ).toBe(true)
    expect(first.body).toEqual({ updatedCount: 2 })
    expect(unread(6n)).toBe(true)
    expect(unread(9n)).toBe(true)
    const again = await http()
      .post("/api/v1/notifications/read-all")
      .auth(tokens.a!, { type: "bearer" })
      .expect(200)
    expect(again.body).toEqual({ updatedCount: 0 })
  })

  it("writes notifications with target and store through the exported writer", async () => {
    const writer = app.get(NotificationWriter)
    const id = await writer.notify({
      userId: 2n,
      type: "TinNhan",
      title: "Tin mới",
      content: "Có tin nhắn mới",
      target: { kind: "conversation", id: "2:10" },
      storeId: 10n,
    })
    expect(
      notifications.rows.find((row) => row.idThongBao === id)
    ).toMatchObject({
      idNguoiDung: 2n,
      loaiDoiTuong: "conversation",
      doiTuongLienQuan: "2:10",
      idCuaHang: 10n,
      daDoc: false,
    })
  })
})
