import "reflect-metadata"
import { ConfigService } from "@nestjs/config"
import type { INestApplication, Provider, Type } from "@nestjs/common"
import { Test } from "@nestjs/testing"
import { ApiExceptionFilter } from "../src/common/filters/api-exception.filter.js"
import { PrismaService } from "../src/infrastructure/database/prisma.service.js"
import { RedisService } from "../src/infrastructure/redis/redis.service.js"
import { AccessTokenGuard } from "../src/modules/auth/access-token.guard.js"
import { JwtService } from "../src/modules/auth/jwt.service.js"
import { FakeDb } from "./shop-fake-db.js"
import { mediaProviders } from "./media-test.js"
import type { CloudinaryFetch } from "../src/modules/media/media.service.js"
import type { GhnFetch } from "../src/modules/shipping/ghn-client.service.js"
import { ghnProviders } from "./ghn-test.js"
import { PasswordService } from "../src/modules/auth/password.service.js"
import { NotificationWriter } from "../src/modules/shop-notifications/notification-writer.service.js"
import { WalletFundsService } from "../src/modules/shop-wallet/wallet-funds.service.js"
import { WalletTopUpService } from "../src/modules/shop-wallet/wallet-top-up.service.js"
import { WalletPinRecoveryService } from "../src/modules/shop-wallet/wallet-pin-recovery.service.js"
import { MailService } from "../src/infrastructure/mail/mail.service.js"
import { VnpayConfigService } from "../src/modules/shop-checkout/vnpay-config.service.js"

// Ứng dụng Nest kiểm thử dùng chung cho checkout, đơn hàng và ví người mua.

export const VNPAY_SECRET = "test-only-vnpay-secret-0000000000"
export const VNPAY_URL = "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html"
export const DAY = 86_400_000

/** Provider PIN, rút tiền và nạp ví dùng chung cho các bộ test ví và checkout. */
export const walletProviders = [
  WalletFundsService,
  WalletPinRecoveryService,
  WalletTopUpService,
  PasswordService,
  NotificationWriter,
  VnpayConfigService,
]

export type SentMail = { to: string; subject: string; text: string }
/** Thư đã "gửi" qua MailService giả; test tự xóa khi cần. */
export const sentMail: SentMail[] = []

/** Redis giả trong bộ nhớ: blacklist rỗng, giới hạn gửi và mã khôi phục (bỏ qua TTL). */
function fakeRedis() {
  const counters = new Map<string, number>()
  const codes = new Map<string, { digest: string; attempts: number }>()
  const lists = new Map<string, string[]>()
  const sets = new Map<string, Set<string>>()
  const channels = new Map<string, Set<(message: string) => void>>()
  return {
    pushRecent: async (key: string, value: string, max: number) => {
      lists.set(key, [...(lists.get(key) ?? []), value].slice(-max))
    },
    readRecent: async (key: string) => [...(lists.get(key) ?? [])],
    addMember: async (key: string, member: string) => {
      sets.set(key, new Set(sets.get(key)).add(member))
    },
    members: async (key: string) => [...(sets.get(key) ?? [])],
    remove: async (...keys: string[]) => {
      for (const key of keys) {
        lists.delete(key)
        sets.delete(key)
      }
    },
    publish: async (channel: string, message: string) => {
      for (const listener of channels.get(channel) ?? []) listener(message)
    },
    subscribe: async (channel: string, listener: (message: string) => void) => {
      const listeners = channels.get(channel) ?? new Set()
      channels.set(channel, listeners.add(listener))
      return () => {
        listeners.delete(listener)
      }
    },
    isBlacklisted: async () => false,
    reserveRecoveryRequest: async (key: string, limit: number) => {
      const next = (counters.get(key) ?? 0) + 1
      counters.set(key, next)
      return next <= limit
    },
    storeRecoveryCode: async (key: string, digest: string) => {
      codes.set(key, { digest, attempts: 0 })
    },
    consumeRecoveryCode: async (key: string, digest: string) => {
      const code = codes.get(key)
      if (!code) return false
      if (code.digest === digest) {
        codes.delete(key)
        return true
      }
      if (++code.attempts >= 5) codes.delete(key)
      return false
    },
  }
}

export const BUYER_A = 1n
export const BUYER_B = 2n
export const SELLER = 3n

type Row = Record<string, unknown>

/** Dữ liệu nền: hai người mua, một người bán với hai gian hàng hoạt động và một tạm đóng. */
export function seed(now = new Date()): Record<string, Row[]> {
  const past = new Date(now.getTime() - 30 * DAY)
  const future = new Date(now.getTime() + 30 * DAY)
  return {
    nguoiDung: [
      {
        idNguoiDung: BUYER_A,
        vaiTro: "NguoiMua",
        trangThai: "HoatDong",
        authVersion: 0,
      },
      {
        idNguoiDung: BUYER_B,
        vaiTro: "NguoiMua",
        trangThai: "HoatDong",
        authVersion: 0,
      },
      {
        idNguoiDung: SELLER,
        vaiTro: "NguoiBan",
        trangThai: "HoatDong",
        authVersion: 0,
      },
    ],
    cuaHang: [
      {
        idCuaHang: 10n,
        idNguoiBan: SELLER,
        tinh: "Thành phố Hà Nội",
        xa: "Phường Hoàn Kiếm",
        diaChiChiTiet: "Kho 10",
        maShop: "CH10",
        tenShop: "Shop Gỗ",
        trangThai: "HoatDong",
        trangThaiXacMinh: "DaXacMinh",
      },
      {
        idCuaHang: 11n,
        idNguoiBan: SELLER,
        tinh: "Thành phố Hà Nội",
        xa: "Phường Ba Đình",
        diaChiChiTiet: "Kho 11",
        maShop: "CH11",
        tenShop: "Shop Đèn",
        trangThai: "HoatDong",
        trangThaiXacMinh: "DaXacMinh",
      },
      {
        idCuaHang: 12n,
        idNguoiBan: SELLER,
        tinh: "Thành phố Hà Nội",
        xa: "Phường Hoàn Kiếm",
        diaChiChiTiet: "Kho 12",
        maShop: "CH12",
        tenShop: "Shop Đóng",
        trangThai: "TamDong",
        trangThaiXacMinh: "DaXacMinh",
      },
    ],
    sanPham: [
      {
        idSanPham: 100n,
        maSanPham: "SP100",
        idCuaHang: 10n,
        tenSanPham: "Bàn gỗ",
        anh: "/p/100.jpg",
        trangThai: "Hien",
        deletedAt: null,
        moderationStatus: "DaDuyet",
      },
      {
        idSanPham: 101n,
        maSanPham: "SP101",
        idCuaHang: 11n,
        tenSanPham: "Đèn bàn",
        anh: null,
        trangThai: "Hien",
        deletedAt: null,
        moderationStatus: "DaDuyet",
      },
      {
        idSanPham: 102n,
        maSanPham: "SP102",
        idCuaHang: 12n,
        tenSanPham: "Ghế",
        anh: null,
        trangThai: "Hien",
        deletedAt: null,
        moderationStatus: "DaDuyet",
      },
    ],
    bienThe: [
      {
        idBienThe: 1000n,
        idSanPham: 100n,
        tenBienThe: "Nâu",
        anh: null,
        gia: "100000",
        tonKho: 10,
        wholesaleTiers: [{ minQuantity: 3, unitPrice: "90000" }],
        deletedAt: null,
        version: 0,
        khoiLuong: 5000,
        chieuDai: 60,
        chieuRong: 40,
        chieuCao: 30,
      },
      {
        idBienThe: 1001n,
        idSanPham: 101n,
        tenBienThe: "Trắng",
        anh: "/v/1001.jpg",
        gia: "50000",
        tonKho: 2,
        wholesaleTiers: [],
        deletedAt: null,
        version: 0,
        khoiLuong: 5000,
        chieuDai: 60,
        chieuRong: 40,
        chieuCao: 30,
      },
      {
        idBienThe: 1002n,
        idSanPham: 102n,
        tenBienThe: "Đen",
        anh: null,
        gia: "1000",
        tonKho: 5,
        wholesaleTiers: [],
        deletedAt: null,
        version: 0,
        khoiLuong: 5000,
        chieuDai: 60,
        chieuRong: 40,
        chieuCao: 30,
      },
    ],
    diaChi: [
      {
        idDiaChi: 20n,
        idNguoiMua: BUYER_A,
        nguoiNhan: "Người A",
        soDienThoai: "0900000001",
        tinh: "Thành phố Hà Nội",
        xa: "Phường Ba Đình",
        diaChiChiTiet: "Số 1",
      },
      {
        idDiaChi: 22n,
        idNguoiMua: BUYER_A,
        nguoiNhan: "Người A",
        soDienThoai: "0900000001",
        tinh: "Thành phố Hà Nội",
        xa: "Phường Ngọc Hà",
        diaChiChiTiet: "Số 3",
      },
      {
        idDiaChi: 21n,
        idNguoiMua: BUYER_B,
        nguoiNhan: "Người B",
        soDienThoai: "0900000002",
        tinh: "Thành phố Hà Nội",
        xa: "Phường Ba Đình",
        diaChiChiTiet: "Số 2",
      },
    ],
    chiTietGioHang: [
      {
        idNguoiMua: BUYER_A,
        idBienThe: 1000n,
        soLuong: 3,
        ngayThem: past,
        updatedAt: past,
      },
      {
        idNguoiMua: BUYER_A,
        idBienThe: 1001n,
        soLuong: 1,
        ngayThem: past,
        updatedAt: past,
      },
      {
        idNguoiMua: BUYER_B,
        idBienThe: 1000n,
        soLuong: 1,
        ngayThem: past,
        updatedAt: past,
      },
    ],
    voucher: [
      {
        idVoucher: 500n,
        idCuaHang: 10n,
        code: "GIAM10",
        tenVoucher: "Giảm 10%",
        loaiGiam: "PhanTram",
        giaTri: "10.00",
        giamToiDa: "20000",
        donToiThieu: "100000",
        soLuong: 5,
        batDau: past,
        ketThuc: future,
        trangThai: "DangChay",
        thoiGianKetThucSom: null,
      },
      {
        idVoucher: 501n,
        idCuaHang: 10n,
        code: "HETLUOT",
        tenVoucher: "Hết lượt",
        loaiGiam: "SoTien",
        giaTri: "5000.00",
        giamToiDa: null,
        donToiThieu: "0",
        soLuong: 0,
        batDau: past,
        ketThuc: future,
        trangThai: "DangChay",
        thoiGianKetThucSom: null,
      },
      {
        idVoucher: 502n,
        idCuaHang: 10n,
        code: "SAPTOI",
        tenVoucher: "Sắp tới",
        loaiGiam: "SoTien",
        giaTri: "5000.00",
        giamToiDa: null,
        donToiThieu: "0",
        soLuong: 5,
        batDau: future,
        ketThuc: new Date(future.getTime() + DAY),
        trangThai: "DangChay",
        thoiGianKetThucSom: null,
      },
    ],
    viDienTu: [
      {
        idNguoiDung: BUYER_A,
        soDu: "1000000",
        trangThai: "HoatDong",
        version: 0,
      },
    ],
  }
}

export async function createShopApp(
  fake: FakeDb,
  controllers: Type<unknown>[],
  providers: Provider[],
  env: Record<string, string> = {},
  cloudinaryFetch?: CloudinaryFetch,
  ghnFetch?: GhnFetch
) {
  const module = await Test.createTestingModule({
    controllers,
    providers: [
      // Cloudinary giả: không có khóa thì ảnh giữ nguyên URL, không gọi mạng.
      ...mediaProviders(cloudinaryFetch),
      // GHN giả đã cấu hình: báo giá checkout tính phí không ra mạng.
      ...ghnProviders(ghnFetch),
      ...providers,
      AccessTokenGuard,
      JwtService,
      { provide: PrismaService, useValue: fake.client() },
      { provide: RedisService, useValue: fakeRedis() },
      {
        provide: MailService,
        useValue: { send: async (mail: SentMail) => void sentMail.push(mail) },
      },
      {
        provide: ConfigService,
        useValue: new ConfigService({
          JWT_SECRET: "test-only-secret-for-shop-orders-000000",
          ...env,
        }),
      },
    ],
  }).compile()
  // rawBody giống main.ts để kiểm tra chữ ký thông báo Cloudinary.
  const app: INestApplication = module.createNestApplication({ rawBody: true })
  app.setGlobalPrefix("api/v1")
  app.useGlobalFilters(new ApiExceptionFilter())
  await app.init()
  const jwt = module.get(JwtService)
  const token = (id: bigint, role = "NguoiMua") =>
    jwt
      .signAccessToken({
        id: id.toString(),
        role,
        email: `u${id}@example.test`,
        name: `U${id}`,
      })
      .then((value) => `Bearer ${value}`)
  return { app, token }
}
