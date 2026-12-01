import "reflect-metadata"
import { ConfigService } from "@nestjs/config"
import type { INestApplication } from "@nestjs/common"
import { Test } from "@nestjs/testing"
import request from "supertest"
import {
  NotificationsGetNotificationResponse,
  NotificationsListNotificationsResponse,
  NotificationsMarkAllReadResponse,
} from "../../../packages/api-contract/src/generated/admin.js"
import { ApiExceptionFilter } from "../src/common/filters/api-exception.filter.js"
import { PrismaService } from "../src/infrastructure/database/prisma.service.js"
import { RedisService } from "../src/infrastructure/redis/redis.service.js"
import { AdminNotificationsController } from "../src/modules/admin-notifications/admin-notifications.controller.js"
import { AdminNotificationsService } from "../src/modules/admin-notifications/admin-notifications.service.js"
import { NotificationPermissionsGuard } from "../src/modules/admin-notifications/notification-permissions.guard.js"
import { AccessTokenGuard } from "../src/modules/auth/access-token.guard.js"
import { JwtService } from "../src/modules/auth/jwt.service.js"

const sentAt = new Date("2026-11-28T09:00:00Z")
const fixture = [
  {
    idThongBao: 4n,
    idNguoiDung: 1n,
    loai: "HeThong",
    tieuDe: "A",
    noiDung: "Nội dung A",
    daDoc: false,
    thoiGianGui: sentAt,
    // Hồ sơ cửa hàng chờ duyệt: client mở trang duyệt cửa hàng 10.
    doiTuongLienQuan: "10" as string | null,
    loaiDoiTuong: "store" as string | null,
  },
  {
    idThongBao: 3n,
    idNguoiDung: 1n,
    loai: "DonHang",
    tieuDe: "B",
    noiDung: "Nội dung B",
    daDoc: false,
    thoiGianGui: sentAt,
    doiTuongLienQuan: "order:5",
    loaiDoiTuong: null,
  },
  {
    idThongBao: 2n,
    idNguoiDung: 1n,
    loai: "HeThong",
    tieuDe: "C",
    noiDung: "Nội dung C",
    daDoc: true,
    thoiGianGui: new Date("2026-11-27T09:00:00Z"),
    doiTuongLienQuan: null,
    loaiDoiTuong: null,
  },
  {
    idThongBao: 1n,
    idNguoiDung: 9n,
    loai: "HeThong",
    tieuDe: "Private",
    noiDung: "Không lộ",
    daDoc: false,
    thoiGianGui: sentAt,
    doiTuongLienQuan: null,
    loaiDoiTuong: null,
  },
]

describe("Admin notifications HTTP", () => {
  let app: INestApplication
  let staffToken: string
  let buyerToken: string
  let active = true
  let job = "QuanTriVien"
  let reads = 0
  let rows = fixture.map((row) => ({ ...row }))
  const db = {
    nguoiDung: {
      findUnique: async ({ where }: { where: { idNguoiDung: bigint } }) => ({
        trangThai: active ? "HoatDong" : "BiKhoa",
        authVersion: 0,
        vaiTro: where.idNguoiDung === 2n ? "NguoiMua" : "NhanVien",
      }),
    },
    nhanVienSan: {
      findUnique: async () => ({
        chucVu: job,
        nguoiDung: {
          vaiTro: "NhanVien",
          trangThai: active ? "HoatDong" : "BiKhoa",
        },
      }),
    },
    thongBao: {
      findMany: async ({
        where,
        take,
      }: {
        where: { idNguoiDung: bigint; daDoc?: boolean; OR?: unknown[] }
        take: number
      }) => {
        reads++
        const cursor = where.OR as
          | [
              { thoiGianGui: { lt: Date } },
              { thoiGianGui: Date; idThongBao: { lt: bigint } },
            ]
          | undefined
        return rows
          .filter(
            (row) =>
              row.idNguoiDung === where.idNguoiDung &&
              (where.daDoc === undefined || row.daDoc === where.daDoc) &&
              (!cursor ||
                row.thoiGianGui < cursor[0].thoiGianGui.lt ||
                (row.thoiGianGui.getTime() ===
                  cursor[1].thoiGianGui.getTime() &&
                  row.idThongBao < cursor[1].idThongBao.lt))
          )
          .sort(
            (a, b) =>
              b.thoiGianGui.getTime() - a.thoiGianGui.getTime() ||
              Number(b.idThongBao - a.idThongBao)
          )
          .slice(0, take)
      },
      count: async ({
        where,
      }: {
        where: { idNguoiDung: bigint; daDoc: boolean }
      }) => {
        reads++
        return rows.filter(
          (row) =>
            row.idNguoiDung === where.idNguoiDung && row.daDoc === where.daDoc
        ).length
      },
      findFirst: async ({
        where,
      }: {
        where: { idThongBao: bigint; idNguoiDung: bigint }
      }) => {
        reads++
        return (
          rows.find(
            (row) =>
              row.idThongBao === where.idThongBao &&
              row.idNguoiDung === where.idNguoiDung
          ) ?? null
        )
      },
      updateMany: async ({
        where,
      }: {
        where: { idNguoiDung: bigint; idThongBao?: bigint; daDoc: boolean }
      }) => {
        reads++
        let count = 0
        rows = rows.map((row) => {
          if (
            row.idNguoiDung !== where.idNguoiDung ||
            (where.idThongBao && row.idThongBao !== where.idThongBao) ||
            row.daDoc !== where.daDoc
          )
            return row
          count++
          return { ...row, daDoc: true }
        })
        return { count }
      },
    },
    $transaction: async (work: (tx: unknown) => Promise<unknown>) => work(db),
  }
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AdminNotificationsController],
      providers: [
        AdminNotificationsService,
        NotificationPermissionsGuard,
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
    staffToken = await jwt.signAccessToken({
      id: "1",
      role: "NhanVien",
      name: "Staff",
      email: "staff@example.test",
    })
    buyerToken = await jwt.signAccessToken({
      id: "2",
      role: "NguoiMua",
      name: "Buyer",
      email: "buyer@example.test",
    })
  })
  beforeEach(() => {
    active = true
    job = "QuanTriVien"
    reads = 0
    rows = fixture.map((row) => ({ ...row }))
  })
  afterAll(async () => {
    await app?.close()
  })

  const list = (query: Record<string, string> = {}, token = staffToken) =>
    request(app.getHttpServer())
      .get("/api/v1/admin/notifications")
      .query(query)
      .auth(token, { type: "bearer" })
  const detail = (id: string, token = staffToken) =>
    request(app.getHttpServer())
      .get("/api/v1/admin/notifications/" + id)
      .auth(token, { type: "bearer" })
  const markAll = (token = staffToken) =>
    request(app.getHttpServer())
      .post("/api/v1/admin/notifications/read-all")
      .auth(token, { type: "bearer" })

  it("requires active staff for every notification route", async () => {
    await request(app.getHttpServer())
      .get("/api/v1/admin/notifications")
      .expect(401)
    await list({}, buyerToken).expect(403)
    await detail("4", buyerToken).expect(403)
    await markAll(buyerToken).expect(403)
    active = false
    await list().expect(401)
    expect(reads).toBe(0)
  })

  it("paginates only own notifications with stable timestamp and ID cursor", async () => {
    job = "KiemDuyetVien"
    const first = await list({ limit: "1" }).expect(200)
    expect(
      NotificationsListNotificationsResponse.safeParse(first.body).success
    ).toBe(true)
    expect(first.body).toMatchObject({
      items: [
        {
          id: "4",
          title: "A",
          relatedObject: "10",
          target: { kind: "store", id: "10" },
        },
      ],
      unreadCount: 2,
      nextCursor: "2026-11-28T09:00:00.000Z|4",
    })
    const second = await list({
      limit: "1",
      cursor: first.body.nextCursor,
    }).expect(200)
    expect(second.body).toMatchObject({
      items: [{ id: "3", relatedObject: "order:5", target: null }],
      unreadCount: 2,
      nextCursor: "2026-11-28T09:00:00.000Z|3",
    })
    const unread = await list({ read: "false" }).expect(200)
    expect(unread.body.items.map((item: { id: string }) => item.id)).toEqual([
      "4",
      "3",
    ])
  })

  it("opens only own notification, marks it read once and never returns another user's data", async () => {
    await detail("1").expect(404)
    const response = await detail("3").expect(200)
    expect(
      NotificationsGetNotificationResponse.safeParse(response.body).success
    ).toBe(true)
    expect(response.body).toMatchObject({
      id: "3",
      read: true,
      relatedObject: "order:5",
      target: null,
    })
    await detail("3").expect(200)
    expect(rows.find((row) => row.idThongBao === 3n)?.daDoc).toBe(true)
    expect((await list().expect(200)).body.unreadCount).toBe(1)
  })

  it("marks every unread own notification and is idempotent", async () => {
    const first = await markAll().expect(200)
    expect(NotificationsMarkAllReadResponse.safeParse(first.body).success).toBe(
      true
    )
    expect(first.body).toEqual({ updatedCount: 2 })
    expect((await markAll().expect(200)).body).toEqual({ updatedCount: 0 })
    expect(rows.find((row) => row.idThongBao === 1n)?.daDoc).toBe(false)
  })

  it("rejects invalid identifiers and query values without reading notifications", async () => {
    await detail("0").expect(400)
    await detail("9223372036854775808").expect(400)
    await list({ limit: "0" }).expect(400)
    await list({ cursor: "not-a-cursor" }).expect(400)
    await list({ read: "maybe" }).expect(400)
    expect(reads).toBe(0)
  })
})
