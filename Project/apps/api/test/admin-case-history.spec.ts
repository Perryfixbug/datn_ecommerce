import "reflect-metadata"
import { ConfigService } from "@nestjs/config"
import type { INestApplication } from "@nestjs/common"
import { Test } from "@nestjs/testing"
import request from "supertest"
import { ApiExceptionFilter } from "../src/common/filters/api-exception.filter.js"
import { PrismaService } from "../src/infrastructure/database/prisma.service.js"
import { RedisService } from "../src/infrastructure/redis/redis.service.js"
import { AdminCaseHistoryController } from "../src/modules/admin-case-history/admin-case-history.controller.js"
import { AdminCaseHistoryService } from "../src/modules/admin-case-history/admin-case-history.service.js"
import { CasePermissionsGuard } from "../src/modules/admin-cases/case-permissions.guard.js"
import { AccessTokenGuard } from "../src/modules/auth/access-token.guard.js"
import { JwtService } from "../src/modules/auth/jwt.service.js"
import { CaseHistoryListCaseHistoryResponse } from "../../../packages/api-contract/src/generated/admin.js"

const date = new Date("2026-11-28T09:00:00Z")
const history = [
  {
    idLichSuXuLy: 3n,
    idNhanVien: 1n,
    hanhDong: "ChapNhan",
    ghiChu: "Lý do",
    thoiGian: date,
  },
  {
    idLichSuXuLy: 7n,
    idNhanVien: 9n,
    hanhDong: "TuChoi",
    ghiChu: null,
    thoiGian: date,
  },
  {
    idLichSuXuLy: 11n,
    idNhanVien: 1n,
    hanhDong: "ChapNhan",
    ghiChu: "Thêm",
    thoiGian: new Date("2026-11-28T10:00:00Z"),
  },
]

describe("Admin case history HTTP", () => {
  let app: INestApplication
  let staffToken: string
  let buyerToken: string
  let job = "QuanTriVien"
  let active = true
  let exists = true
  let rows = [...history]
  let reads = 0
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
    khieuNai: {
      findUnique: async ({ where }: { where: { idKhieuNai: bigint } }) => {
        reads++
        return exists && where.idKhieuNai === 3n ? { idKhieuNai: 3n } : null
      },
    },
    baoCao: {
      findUnique: async ({ where }: { where: { idBaoCao: bigint } }) => {
        reads++
        return exists && where.idBaoCao === 3n ? { idBaoCao: 3n } : null
      },
    },
    tranhChap: {
      findUnique: async ({
        where,
      }: {
        where: { idDonHang_idCuaHang: { idDonHang: bigint; idCuaHang: bigint } }
      }) => {
        reads++
        return exists &&
          where.idDonHang_idCuaHang.idDonHang === 3n &&
          where.idDonHang_idCuaHang.idCuaHang === 4n
          ? { idDonHang: 3n }
          : null
      },
    },
    lichSuXuLy: {
      findMany: async ({
        where,
        take,
      }: {
        where: Record<string, unknown>
        take: number
      }) => {
        reads++
        const filter =
          where.idKhieuNai === 3n ||
          where.idBaoCao === 3n ||
          (where.idDonHang === 3n && where.idCuaHang === 4n)
        if (!filter) throw new Error("missing case filter")
        const cursor = where.OR as
          | [
              { thoiGian: { gt: Date } },
              { thoiGian: Date; idLichSuXuLy: { gt: bigint } },
            ]
          | undefined
        return rows
          .filter(
            (row) =>
              !cursor ||
              row.thoiGian > cursor[0].thoiGian.gt ||
              (row.thoiGian.getTime() === cursor[1].thoiGian.getTime() &&
                row.idLichSuXuLy > cursor[1].idLichSuXuLy.gt)
          )
          .sort(
            (a, b) =>
              a.thoiGian.getTime() - b.thoiGian.getTime() ||
              Number(a.idLichSuXuLy - b.idLichSuXuLy)
          )
          .slice(0, take)
      },
    },
  }

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AdminCaseHistoryController],
      providers: [
        AdminCaseHistoryService,
        CasePermissionsGuard,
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
    job = "QuanTriVien"
    active = true
    exists = true
    rows = [...history]
    reads = 0
  })
  afterAll(async () => {
    await app?.close()
  })

  const list = (query: Record<string, string>, token = staffToken) =>
    request(app.getHttpServer())
      .get("/api/v1/admin/case-history")
      .query(query)
      .auth(token, { type: "bearer" })

  it("requires an active staff member with case read permission", async () => {
    await request(app.getHttpServer())
      .get("/api/v1/admin/case-history")
      .query({ caseId: "complaint:3" })
      .expect(401)
    await list({ caseId: "complaint:3" }, buyerToken).expect(403)
    job = "Khac"
    await list({ caseId: "complaint:3" }).expect(403)
    active = false
    await list({ caseId: "complaint:3" }).expect(401)
    expect(reads).toBe(0)
  })

  it("rejects malformed IDs and pagination before reading history", async () => {
    for (const query of [
      {},
      { caseId: "dispute:3" },
      { caseId: "report:0" },
      { caseId: "complaint:9223372036854775808" },
      { caseId: "complaint:3", limit: "0" },
      { caseId: "complaint:3", limit: "1.5" },
      { caseId: "complaint:3", limit: "101" },
      { caseId: "complaint:3", cursor: "0" },
      {
        caseId: "complaint:3",
        cursor: "2026-11-28T09:00:00.000Z|9223372036854775808",
      },
      { caseId: "complaint:3", cursor: "2026-99-28T09:00:00.000Z|7" },
    ])
      await list(query).expect(400)
    expect(reads).toBe(0)
  })

  it("returns ordered pages with stable cursor and only public fields", async () => {
    job = "KiemDuyetVien"
    const first = await list({ caseId: "complaint:3", limit: "2" }).expect(200)
    expect(
      CaseHistoryListCaseHistoryResponse.safeParse(first.body).success
    ).toBe(true)
    expect(first.body).toEqual({
      items: [
        {
          historyId: "3",
          actorId: "1",
          action: "ChapNhan",
          reason: "Lý do",
          createdAt: date.toISOString(),
        },
        {
          historyId: "7",
          actorId: "9",
          action: "TuChoi",
          reason: null,
          createdAt: date.toISOString(),
        },
      ],
      nextCursor: "2026-11-28T09:00:00.000Z|7",
    })
    const second = await list({
      caseId: "complaint:3",
      cursor: "2026-11-28T09:00:00.000Z|7",
      limit: "2",
    }).expect(200)
    expect(second.body).toEqual({
      items: [
        {
          historyId: "11",
          actorId: "1",
          action: "ChapNhan",
          reason: "Thêm",
          createdAt: "2026-11-28T10:00:00.000Z",
        },
      ],
      nextCursor: null,
    })
  })

  it("checks each case kind and distinguishes missing cases from empty history", async () => {
    job = "NhanVienVanHanh"
    for (const caseId of ["report:3", "dispute:3:4"])
      await list({ caseId }).expect(200)
    rows = []
    const empty = await list({ caseId: "complaint:3" }).expect(200)
    expect(empty.body).toEqual({ items: [], nextCursor: null })
    exists = false
    await list({ caseId: "complaint:3" }).expect(404)
    await list({ caseId: "report:3" }).expect(404)
    await list({ caseId: "dispute:3:4" }).expect(404)
  })
})
