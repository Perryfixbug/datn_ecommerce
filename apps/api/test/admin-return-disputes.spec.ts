import "reflect-metadata"
import { jest } from "@jest/globals"
import { Test } from "@nestjs/testing"
import { ConfigService } from "@nestjs/config"
import type { INestApplication } from "@nestjs/common"
import request from "supertest"
import { AdminReturnDisputesController } from "../src/modules/admin-return-disputes/admin-return-disputes.controller.js"
import { AdminReturnDisputesService } from "../src/modules/admin-return-disputes/admin-return-disputes.service.js"
import { DisputePermissionsGuard } from "../src/modules/admin-return-disputes/dispute-permissions.guard.js"
import { AccessTokenGuard } from "../src/modules/auth/access-token.guard.js"
import { JwtService } from "../src/modules/auth/jwt.service.js"
import { PrismaService } from "../src/infrastructure/database/prisma.service.js"
import { RedisService } from "../src/infrastructure/redis/redis.service.js"
import { ApiExceptionFilter } from "../src/common/filters/api-exception.filter.js"
import { Prisma } from "../generated/prisma/client.js"
import { ReturnDisputesDecideReturnDisputeResponse } from "../../../packages/api-contract/src/generated/admin.js"

describe("Admin return dispute decision HTTP", () => {
  let app: INestApplication
  let staffToken: string
  let buyerToken: string
  let job = "QuanTriVien"
  let active = true
  let status = "ChoXuLy"
  let fail: "history" | "secondNotice" | "conflict" | null = null
  let history: Record<string, unknown>[] = []
  let notices: Record<string, unknown>[] = []
  const findDispute = jest.fn(
    async ({
      where,
    }: {
      where: { idDonHang_idCuaHang: { idDonHang: bigint; idCuaHang: bigint } }
    }) => {
      const ids = where.idDonHang_idCuaHang
      return ids.idDonHang === 3n && ids.idCuaHang === 4n
        ? {
            hoanHang: {
              donHangRieng: {
                donHang: { idNguoiMua: 2n },
                cuaHang: { idNguoiBan: 8n },
              },
            },
          }
        : null
    }
  )
  const db = {
    nguoiDung: {
      findUnique: async ({ where }: { where: { idNguoiDung: bigint } }) => ({
        trangThai: active ? "HoatDong" : "BiKhoa",
        authVersion: 0,
        vaiTro: where.idNguoiDung === 1n ? "NhanVien" : "NguoiMua",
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
    tranhChap: {
      findUnique: findDispute,
      updateMany: jest.fn(
        async ({
          where,
          data,
        }: {
          where: {
            idDonHang: bigint
            idCuaHang: bigint
            trangThaiTranhChap: string
          }
          data: { trangThaiTranhChap: string }
        }) => {
          if (
            where.idDonHang !== 3n ||
            where.idCuaHang !== 4n ||
            status !== where.trangThaiTranhChap
          )
            return { count: 0 }
          status = data.trangThaiTranhChap
          return { count: 1 }
        }
      ),
    },
    lichSuXuLy: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        if (fail === "history") throw new Error("private SQL")
        history.push(data)
      },
    },
    thongBao: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        if (fail === "secondNotice" && notices.length === 1)
          throw new Error("private SQL")
        notices.push(data)
      },
    },
    $transaction: async <T>(work: (tx: unknown) => Promise<T>) => {
      if (fail === "conflict")
        throw new Prisma.PrismaClientKnownRequestError("conflict", {
          code: "P2034",
          clientVersion: "test",
        })
      const before = { status, history: [...history], notices: [...notices] }
      try {
        return await work(db)
      } catch (error) {
        status = before.status
        history = before.history
        notices = before.notices
        throw error
      }
    },
  }

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AdminReturnDisputesController],
      providers: [
        AdminReturnDisputesService,
        DisputePermissionsGuard,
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
    status = "ChoXuLy"
    fail = null
    history = []
    notices = []
    jest.clearAllMocks()
  })
  afterAll(async () => {
    await app?.close()
  })

  const base = "/api/v1/admin/return-disputes/"
  const decide = (
    id = "dispute:3:4",
    body: unknown = { outcome: "NguoiMuaThang", reason: " Bằng chứng hợp lệ " },
    token = staffToken
  ) =>
    request(app.getHttpServer())
      .post(base + id + "/decision")
      .auth(token, { type: "bearer" })
      .send(body)

  it("requires an active authorized staff account", async () => {
    await request(app.getHttpServer())
      .post(base + "dispute:3:4/decision")
      .send({})
      .expect(401)
    await decide("dispute:3:4", {}, buyerToken).expect(403)
    for (const value of ["KiemDuyetVien", "Unknown"]) {
      job = value
      await decide().expect(403)
    }
    job = "QuanTriVien"
    active = false
    await decide().expect(401)
    expect(status).toBe("ChoXuLy")
    expect(history).toHaveLength(0)
  })

  it("validates compound IDs and required decision before DB access", async () => {
    for (const id of [
      "3:4",
      "report:3",
      "dispute:0:4",
      "dispute:3:0",
      "dispute:3:9999999999999999999",
    ])
      await decide(id).expect(400)
    for (const body of [
      {},
      { outcome: "ChapNhan", reason: "x" },
      { outcome: "NguoiMuaThang", reason: " " },
      { outcome: "NguoiMuaThang", reason: "x".repeat(1001) },
    ])
      await decide("dispute:3:4", body).expect(400)
    expect(findDispute).not.toHaveBeenCalled()
  })

  it("decides for the buyer once with both notifications and no financial writes", async () => {
    await decide("dispute:3:99").expect(404)
    const response = await decide().expect(200)
    expect(
      ReturnDisputesDecideReturnDisputeResponse.safeParse(response.body).success
    ).toBe(true)
    expect(response.body).toMatchObject({
      disputeId: "dispute:3:4",
      status: "DaPhanQuyet",
      outcome: "NguoiMuaThang",
      reason: "Bằng chứng hợp lệ",
      handlerId: "1",
    })
    expect(status).toBe("DaPhanQuyet")
    expect(history).toEqual([
      expect.objectContaining({
        idDonHang: 3n,
        idCuaHang: 4n,
        idNhanVien: 1n,
        hanhDong: "NguoiMuaThang",
        ghiChu: "Bằng chứng hợp lệ",
      }),
    ])
    expect(notices.map((row) => row.idNguoiDung)).toEqual([2n, 8n])
    expect(
      notices.every(
        (row) =>
          row.doiTuongLienQuan === "dispute:3:4" && row.loai === "TranhChap"
      )
    ).toBe(true)
    await decide().expect(409)
    expect(history).toHaveLength(1)
    expect(notices).toHaveLength(2)
  })

  it("allows operations staff to decide for the seller", async () => {
    job = "NhanVienVanHanh"
    const response = await decide("dispute:3:4", {
      outcome: "NguoiBanThang",
      reason: "Người bán cung cấp đủ bằng chứng",
    }).expect(200)
    expect(response.body.outcome).toBe("NguoiBanThang")
    expect(history).toEqual([
      expect.objectContaining({ hanhDong: "NguoiBanThang" }),
    ])
  })

  it("rolls back history or second notice failures and reports serialization conflicts", async () => {
    for (const step of ["history", "secondNotice"] as const) {
      fail = step
      const response = await decide().expect(500)
      expect(JSON.stringify(response.body)).not.toContain("SQL")
      expect(status).toBe("ChoXuLy")
      expect(history).toHaveLength(0)
      expect(notices).toHaveLength(0)
    }
    fail = "conflict"
    await decide().expect(409)
  })
})
