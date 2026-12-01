import "reflect-metadata"
import { ConfigService } from "@nestjs/config"
import type { INestApplication, Provider, Type } from "@nestjs/common"
import { Test } from "@nestjs/testing"
import request from "supertest"
import { ApiExceptionFilter } from "../src/common/filters/api-exception.filter.js"
import { PrismaService } from "../src/infrastructure/database/prisma.service.js"
import { RedisService } from "../src/infrastructure/redis/redis.service.js"
import { AccessTokenGuard } from "../src/modules/auth/access-token.guard.js"
import { JwtService } from "../src/modules/auth/jwt.service.js"
import { mediaProviders } from "./media-test.js"

// Ứng dụng Nest kiểm thử cho các module tương tác của người bán (S-032–S-044).
// Người bán A (7) sở hữu gian hàng 10 và 11, người bán B (8) sở hữu 20; 2 là người mua.

export const SELLER_A = 7n
export const SELLER_B = 8n
export const BUYER = 2n

export const ownerStores = () => [
  { idCuaHang: 10n, idNguoiBan: SELLER_A, tenShop: "Gỗ Việt" },
  { idCuaHang: 11n, idNguoiBan: SELLER_A, tenShop: "Đèn Việt" },
  { idCuaHang: 20n, idNguoiBan: SELLER_B, tenShop: "Nhà Xinh" },
]

export const storeRow = (
  store: { idCuaHang: bigint; idNguoiBan: bigint; tenShop: string },
  trangThai = "HoatDong"
) => ({ ...store, trangThai, trangThaiXacMinh: "DaXacMinh" })

export type TestApp = {
  app: INestApplication
  as: (who: "a" | "b" | "buyer") => {
    get: (path: string) => request.Test
    post: (path: string, body?: object) => request.Test
    put: (path: string, body?: object) => request.Test
    patch: (path: string, body?: object) => request.Test
    delete: (path: string) => request.Test
  }
  anonymous: () => ReturnType<typeof request>
}

export async function createSellerApp(
  controllers: Type[],
  providers: Provider[],
  db: Record<string, unknown>
): Promise<TestApp> {
  const roles = new Map([
    [SELLER_A, "NguoiBan"],
    [SELLER_B, "NguoiBan"],
    [BUYER, "NguoiMua"],
  ])
  const prisma = {
    nguoiDung: {
      findUnique: async ({ where }: { where: { idNguoiDung: bigint } }) => ({
        trangThai: "HoatDong",
        authVersion: 0,
        vaiTro: roles.get(where.idNguoiDung),
      }),
    },
    $transaction: async (work: (tx: unknown) => Promise<unknown>) =>
      work(prisma),
  }
  // Getter giữ nguyên để fixture có thể đổi bảng giữa các test.
  Object.defineProperties(prisma, Object.getOwnPropertyDescriptors(db))
  const module = await Test.createTestingModule({
    controllers,
    providers: [
      ...mediaProviders(),
      ...providers,
      AccessTokenGuard,
      JwtService,
      {
        provide: ConfigService,
        useValue: { get: () => "test-secret-at-least-32-characters-long" },
      },
      { provide: PrismaService, useValue: prisma },
      { provide: RedisService, useValue: { isBlacklisted: async () => false } },
    ],
  }).compile()
  const app = module.createNestApplication()
  app.setGlobalPrefix("api/v1")
  app.useGlobalFilters(new ApiExceptionFilter())
  await app.init()
  const jwt = module.get(JwtService)
  const tokens: Record<string, string> = {}
  for (const [name, id, role] of [
    ["a", SELLER_A, "NguoiBan"],
    ["b", SELLER_B, "NguoiBan"],
    ["buyer", BUYER, "NguoiMua"],
  ] as const)
    tokens[name] = await jwt.signAccessToken({
      id: id.toString(),
      role,
      name,
      email: `${name}@example.test`,
    })
  const server = () => request(app.getHttpServer())
  return {
    app,
    anonymous: server,
    as: (who) => ({
      get: (path) =>
        server()
          .get("/api/v1" + path)
          .auth(tokens[who]!, { type: "bearer" }),
      post: (path, body) =>
        server()
          .post("/api/v1" + path)
          .auth(tokens[who]!, { type: "bearer" })
          .send(body),
      put: (path, body) =>
        server()
          .put("/api/v1" + path)
          .auth(tokens[who]!, { type: "bearer" })
          .send(body),
      patch: (path, body) =>
        server()
          .patch("/api/v1" + path)
          .auth(tokens[who]!, { type: "bearer" })
          .send(body),
      delete: (path) =>
        server()
          .delete("/api/v1" + path)
          .auth(tokens[who]!, { type: "bearer" }),
    }),
  }
}
