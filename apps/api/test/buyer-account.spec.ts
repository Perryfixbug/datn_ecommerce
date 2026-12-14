import "reflect-metadata"
import { ConfigService } from "@nestjs/config"
import type { INestApplication } from "@nestjs/common"
import { Test } from "@nestjs/testing"
import request from "supertest"
import { ApiExceptionFilter } from "../src/common/filters/api-exception.filter.js"
import { PrismaService } from "../src/infrastructure/database/prisma.service.js"
import {
  MailService,
  type MailMessage,
} from "../src/infrastructure/mail/mail.service.js"
import { RedisService } from "../src/infrastructure/redis/redis.service.js"
import { Prisma } from "../generated/prisma/client.js"
import { AccessTokenGuard } from "../src/modules/auth/access-token.guard.js"
import { AuthController } from "../src/modules/auth/auth.controller.js"
import { AuthService } from "../src/modules/auth/auth.service.js"
import { JwtService } from "../src/modules/auth/jwt.service.js"
import { PasswordService } from "../src/modules/auth/password.service.js"
import {
  BuyerAccountController,
  BuyerLocationsController,
  BuyerRegistrationController,
} from "../src/modules/buyer-account/buyer-account.controller.js"
import { BuyerAccountService } from "../src/modules/buyer-account/buyer-account.service.js"
import { AccountRecoveryService } from "../src/modules/account/account-recovery.service.js"
import { AccountService } from "../src/modules/account/account.service.js"

import { buyerMediaToken } from "../src/common/media-path.js"
import {
  fakeCloudinary,
  mediaProviders,
  TEST_CLOUD,
  TEST_CLOUD_SECRET,
  tempUrl,
} from "./media-test.js"

import {
  SellerAuthController,
  SellerProfileController,
} from "../src/modules/seller-account/seller-account.controller.js"

type Account = {
  idNguoiDung: bigint
  email: string
  soDienThoai: string
  hoTen: string
  matKhauHash: string
  vaiTro: string
  trangThai: string
  authVersion: number
  ngaySinh?: Date | null
  gioiTinh?: string | null
  nguoiMua?: { anhDaiDien: string | null }
}

describe("API nhóm tài khoản và địa chỉ người mua", () => {
  let app: INestApplication
  let jwt: JwtService
  let accounts: Account[]
  const recoveryCodes = new Map<string, string>()
  const mail: MailMessage[] = []
  const cloud = fakeCloudinary()
  let failUpdate = false
  const addresses = [
    {
      idDiaChi: 20n,
      idNguoiMua: 1n,
      nguoiNhan: "A",
      diaChiChiTiet: "Số 1",
      xa: "Phường A",
      tinh: "Hà Nội",
      soDienThoai: "0900000001",
      macDinh: true,
      loaiDiaChi: "NhaRieng",
    },
    {
      idDiaChi: 21n,
      idNguoiMua: 2n,
      nguoiNhan: "B",
      diaChiChiTiet: "Số 2",
      xa: "Phường B",
      tinh: "Hà Nội",
      soDienThoai: "0900000002",
      macDinh: false,
      loaiDiaChi: "NhaRieng",
    },
  ]
  const db = {
    nguoiDung: {
      findUnique: async ({ where }: { where: { idNguoiDung: bigint } }) =>
        accounts.find((row) => row.idNguoiDung === where.idNguoiDung),
      findMany: async ({ where }: { where: { email: string } }) =>
        accounts.filter((row) => row.email === where.email),
      findFirst: async ({
        where,
      }: {
        where: {
          idNguoiDung?: bigint
          vaiTro?: string
          email?: { equals: string }
          OR?: [
            { email: { equals: string } },
            { soDienThoai: string; vaiTro: string },
          ]
        }
      }) => {
        if (where.OR) {
          const [email, phone] = where.OR
          return accounts.find(
            (row) =>
              row.email.toLowerCase() === email.email.equals.toLowerCase() ||
              (row.soDienThoai === phone.soDienThoai &&
                row.vaiTro === phone.vaiTro)
          )
        }
        return accounts.find(
          (row) =>
            (where.idNguoiDung === undefined ||
              row.idNguoiDung === where.idNguoiDung) &&
            (!where.email ||
              row.email.toLowerCase() === where.email.equals.toLowerCase()) &&
            row.vaiTro === where.vaiTro
        )
      },
      create: async ({
        data,
      }: {
        data: Account & {
          nguoiMua?: { create: object }
          nguoiBan?: { create: object }
        }
      }) => {
        expect(
          data.vaiTro === "NguoiBan"
            ? data.nguoiBan?.create
            : data.nguoiMua?.create
        ).toEqual({})
        const row = { ...data, authVersion: 0 }
        accounts.push(row)
        return row
      },
      update: async ({
        where,
        data,
      }: {
        where: { idNguoiDung: bigint; vaiTro: string }
        data: {
          hoTen?: string
          ngaySinh?: Date | null
          gioiTinh?: string | null
          nguoiMua?: { update: { anhDaiDien: string | null } }
        }
      }) => {
        if (failUpdate) throw new Error("DB lỗi")
        const row = accounts.find(
          (item) =>
            item.idNguoiDung === where.idNguoiDung &&
            item.vaiTro === where.vaiTro
        )!
        if (data.hoTen !== undefined) row.hoTen = data.hoTen
        if (data.ngaySinh !== undefined) row.ngaySinh = data.ngaySinh
        if (data.gioiTinh !== undefined) row.gioiTinh = data.gioiTinh
        if (data.nguoiMua)
          row.nguoiMua = { anhDaiDien: data.nguoiMua.update.anhDaiDien }
        return row
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: { idNguoiDung: bigint; authVersion?: number }
        data: { matKhauHash?: string }
      }) => {
        const row = accounts.find(
          (item) =>
            item.idNguoiDung === where.idNguoiDung &&
            (where.authVersion === undefined ||
              item.authVersion === where.authVersion)
        )
        if (row && data.matKhauHash) {
          row.matKhauHash = data.matKhauHash
          row.authVersion++
        }
        return { count: Number(Boolean(row)) }
      },
    },
    diaChi: {
      create: async ({ data }: { data: (typeof addresses)[number] }) => {
        addresses.push(data)
        return data
      },
      deleteMany: async ({
        where,
      }: {
        where: { idNguoiMua: bigint; idDiaChi: bigint; macDinh: boolean }
      }) => {
        const index = addresses.findIndex(
          (row) =>
            row.idNguoiMua === where.idNguoiMua &&
            row.idDiaChi === where.idDiaChi &&
            row.macDinh === where.macDinh
        )
        if (index < 0) return { count: 0 }
        addresses.splice(index, 1)
        return { count: 1 }
      },
      findMany: async ({ where }: { where: { idNguoiMua: bigint } }) =>
        addresses.filter((row) => row.idNguoiMua === where.idNguoiMua),
      findFirst: async ({
        where,
      }: {
        where: { idNguoiMua: bigint; idDiaChi?: bigint; macDinh?: boolean }
      }) =>
        addresses.find(
          (row) =>
            row.idNguoiMua === where.idNguoiMua &&
            (where.idDiaChi === undefined || row.idDiaChi === where.idDiaChi) &&
            (where.macDinh === undefined || row.macDinh === where.macDinh)
        ),
      updateMany: async ({
        where,
      }: {
        where: {
          idNguoiMua: bigint
          idDiaChi: { not: bigint }
          macDinh: boolean
        }
      }) => {
        const selected = addresses.filter(
          (row) =>
            row.idNguoiMua === where.idNguoiMua &&
            row.idDiaChi !== where.idDiaChi.not &&
            row.macDinh === where.macDinh
        )
        for (const row of selected) row.macDinh = false
        return { count: selected.length }
      },
      update: async ({
        where,
        data,
      }: {
        where: { idNguoiMua: bigint; idDiaChi: bigint }
        data: Partial<(typeof addresses)[number]>
      }) => {
        const row = addresses.find(
          (item) =>
            item.idNguoiMua === where.idNguoiMua &&
            item.idDiaChi === where.idDiaChi
        )
        if (!row)
          throw new Prisma.PrismaClientKnownRequestError(
            "Không tìm thấy địa chỉ",
            { code: "P2025", clientVersion: "test" }
          )
        Object.assign(row, data)
        return row
      },
    },
    refreshToken: {
      create: async () => ({}),
      updateMany: async () => ({ count: 1 }),
    },
  }
  const transaction = async (work: (client: typeof db) => Promise<unknown>) =>
    work(db)
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [
        AuthController,
        BuyerAccountController,
        BuyerRegistrationController,
        BuyerLocationsController,
        SellerAuthController,
        SellerProfileController,
      ],
      providers: [
        BuyerAccountService,
        AccountRecoveryService,
        AccountService,
        AuthService,
        AccessTokenGuard,
        JwtService,
        PasswordService,
        ...mediaProviders(cloud.fetch, true),
        {
          provide: PrismaService,
          useValue: { ...db, $transaction: transaction },
        },
        {
          provide: RedisService,
          useValue: {
            isBlacklisted: async () => false,
            reserveRecoveryRequest: async () => true,
            counter: async () => 0,
            incrementCounter: async () => 1,
            remove: async () => undefined,
            storeRecoveryCode: async (key: string, value: string) => {
              recoveryCodes.set(key, value)
            },
            consumeRecoveryCode: async (key: string, value: string) =>
              recoveryCodes.get(key) === value && recoveryCodes.delete(key),
          },
        },
        {
          provide: MailService,
          useValue: {
            configured: true,
            send: async (message: MailMessage) => {
              mail.push(message)
            },
          },
        },
        {
          provide: ConfigService,
          useValue: new ConfigService({
            JWT_SECRET: "test-only-secret-for-buyer-account-000000",
          }),
        },
      ],
    }).compile()
    app = module.createNestApplication()
    app.setGlobalPrefix("api/v1")
    app.useGlobalFilters(new ApiExceptionFilter())
    jwt = module.get(JwtService)
    await app.init()
  })
  afterAll(async () => {
    await app?.close()
  })
  beforeEach(() => {
    cloud.calls.length = 0
    failUpdate = false
    accounts = ["NguoiMua", "NguoiMua", "NguoiBan", "NguoiMua"].map(
      (role, index) => ({
        idNguoiDung: BigInt(index + 1),
        vaiTro: role,
        trangThai: "HoatDong",
        authVersion: 0,
        email: `account${index}@example.test`,
        soDienThoai: `090000000${index}`,
        hoTen: `Tên ${index}`,
        matKhauHash: "",
      })
    )
  })
  const token = (index: number) => {
    const data = accounts[index]!
    return jwt.signAccessToken({
      id: data.idNguoiDung.toString(),
      role: data.vaiTro,
      email: data.email,
      name: data.hoTen,
    })
  }

  it("đăng ký Buyer rồi đăng nhập qua Auth thật, từ chối email trùng và trường sai", async () => {
    const http = request(app.getHttpServer())
    const payload = {
      email: "new@example.test",
      phone: "0901111111",
      password: "test-password",
    }
    await http
      .post("/api/v1/auth/register")
      .send({ ...payload, password: "1" })
      .expect(400)
    await http
      .post("/api/v1/auth/register")
      .send({ ...payload, role: "NhanVien" })
      .expect(400)
    const account = await http
      .post("/api/v1/auth/register")
      .send(payload)
      .expect(201)
    expect(account.body).toEqual({
      id: expect.stringMatching(/^\d+$/),
      name: "Người mua",
      email: payload.email,
      role: "NguoiMua",
    })
    await http
      .post("/api/v1/auth/register")
      .send({ ...payload, email: "NEW@example.test", phone: "0902222222" })
      .expect(409)
    await http
      .post("/api/v1/auth/register")
      .send({ ...payload, email: "other@example.test" })
      .expect(409)
    const login = await http
      .post("/api/v1/auth/login")
      .send({ email: payload.email, password: payload.password })
      .expect(201)
    expect(login.body.user.id).toBe(account.body.id)
    expect(login.body.accessToken).toEqual(expect.any(String))
  })

  it("trả sổ địa chỉ theo phiên và danh sách rỗng", async () => {
    const http = request(app.getHttpServer())
    await http.get("/api/v1/me/addresses").expect(401)
    await http
      .get("/api/v1/me/addresses")
      .auth(await token(2), { type: "bearer" })
      .expect(403)
    const first = await http
      .get("/api/v1/me/addresses?buyerId=2")
      .auth(await token(0), { type: "bearer" })
      .expect(200)
    const second = await http
      .get("/api/v1/me/addresses")
      .auth(await token(1), { type: "bearer" })
      .expect(200)
    expect(first.body.items).toEqual([
      {
        addressId: "20",
        recipientName: "A",
        address: "Số 1, Phường A, Hà Nội",
        detail: "Số 1",
        type: "NhaRieng",
        phone: "0900000001",
        isDefault: true,
      },
    ])
    expect(second.body.items[0].addressId).toBe("21")
    await http
      .get("/api/v1/me/addresses")
      .auth(await token(3), { type: "bearer" })
      .expect(200, { items: [] })
  })

  it("đặt mặc định đúng chủ sở hữu và hỗ trợ gọi lặp", async () => {
    const old = addresses[0]!
    const other = addresses[1]!
    const owned = { ...old, idDiaChi: 22n, macDinh: false }
    addresses.push(owned)
    try {
      const http = request(app.getHttpServer())
      const bearer = await token(0)
      await http
        .post("/api/v1/me/addresses/21/default")
        .auth(bearer, { type: "bearer" })
        .expect(404)
      expect(old.macDinh).toBe(true)
      expect(other.macDinh).toBe(false)
      await http
        .post("/api/v1/me/addresses/abc/default")
        .auth(bearer, { type: "bearer" })
        .expect(400)
      const response = await http
        .post("/api/v1/me/addresses/22/default")
        .auth(bearer, { type: "bearer" })
        .expect(200)
      expect(response.body).toMatchObject({ addressId: "22", isDefault: true })
      await http
        .post("/api/v1/me/addresses/22/default")
        .auth(bearer, { type: "bearer" })
        .expect(200)
      expect(
        addresses
          .filter((row) => row.idNguoiMua === 1n && row.macDinh)
          .map((row) => row.idDiaChi)
      ).toEqual([22n])
    } finally {
      addresses.pop()
      old.macDinh = true
    }
  })

  it("chặn xóa địa chỉ mặc định và địa chỉ của người khác", async () => {
    const http = request(app.getHttpServer())
    const mine = await token(0)
    const other = await token(1)
    await http
      .delete("/api/v1/me/addresses/20")
      .auth(mine, { type: "bearer" })
      .expect(409)
    await http
      .delete("/api/v1/me/addresses/21")
      .auth(mine, { type: "bearer" })
      .expect(404)
    const original = addresses[1]!
    try {
      await http
        .delete("/api/v1/me/addresses/21")
        .auth(other, { type: "bearer" })
        .expect(204)
      await http
        .get("/api/v1/me/addresses")
        .auth(other, { type: "bearer" })
        .expect(200, { items: [] })
    } finally {
      if (!addresses.some((row) => row.idDiaChi === original.idDiaChi))
        addresses.push(original)
    }
    expect(addresses[0]?.macDinh).toBe(true)
  })

  it("đổi mật khẩu cần mật khẩu cũ đúng, xác nhận khớp và thu hồi phiên cũ", async () => {
    const http = request(app.getHttpServer())
    const account = accounts[0]!
    const password = "mat-khau-cu"
    account.matKhauHash = await new PasswordService().hash(password)
    const bearer = await token(0)
    const update = {
      currentPassword: password,
      newPassword: "mat-khau-moi",
      confirmPassword: "mat-khau-moi",
    }
    await http
      .post("/api/v1/me/password")
      .auth(bearer, { type: "bearer" })
      .send({ ...update, confirmPassword: "khong-khop" })
      .expect(400)
    await http
      .post("/api/v1/me/password")
      .auth(bearer, { type: "bearer" })
      .send({ ...update, currentPassword: "khong-dung" })
      .expect(400)
    expect(account.authVersion).toBe(0)
    await http
      .post("/api/v1/me/password")
      .auth(bearer, { type: "bearer" })
      .send(update)
      .expect(204)
    await http.get("/api/v1/me").auth(bearer, { type: "bearer" }).expect(401)
    await http
      .post("/api/v1/auth/login")
      .send({ email: account.email, password })
      .expect(401)
    await http
      .post("/api/v1/auth/login")
      .send({ email: account.email, password: update.newPassword })
      .expect(201)
  })

  it("đọc và cập nhật hồ sơ cá nhân, chặn giả mạo danh tính và trường ngoài hợp đồng", async () => {
    const http = request(app.getHttpServer())
    const buyer = await token(0)
    const other = await token(1)
    await http.get("/api/v1/me").expect(401)
    await http
      .patch("/api/v1/me")
      .auth(await token(2), { type: "bearer" })
      .send({ name: "Tên khác" })
      .expect(403)
    await http
      .patch("/api/v1/me")
      .auth(buyer, { type: "bearer" })
      .send({ name: "   " })
      .expect(400)
    await http
      .patch("/api/v1/me")
      .auth(buyer, { type: "bearer" })
      .send({ name: "X", id: "2" })
      .expect(400)
    const changed = await http
      .patch("/api/v1/me")
      .auth(buyer, { type: "bearer" })
      .send({ name: "  Tên mới  " })
      .expect(200)
    expect(changed.body).toEqual({
      id: "1",
      name: "Tên mới",
      email: "account0@example.test",
      phone: "0900000000",
      birthDate: null,
      gender: null,
      avatarUrl: null,
    })
    const mine = await http
      .get("/api/v1/me")
      .auth(buyer, { type: "bearer" })
      .expect(200)
    const theirs = await http
      .get("/api/v1/me")
      .auth(other, { type: "bearer" })
      .expect(200)
    expect(mine.body).toEqual(changed.body)
    expect(theirs.body).toMatchObject({ id: "2", name: "Tên 1" })
  })

  it("lưu, giữ nguyên và xóa ngày sinh, giới tính; chặn ngày không hợp lệ", async () => {
    const http = request(app.getHttpServer())
    const buyer = await token(0)
    const patch = (body: object) =>
      http.patch("/api/v1/me").auth(buyer, { type: "bearer" }).send(body)
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh",
    }).format(new Date())
    for (const birthDate of [today, "2999-01-01", "1899-12-31", "2002-02-30"])
      await patch({ birthDate }).expect(400)
    await patch({ gender: "Nu " }).expect(400)
    const saved = await patch({ birthDate: "2002-08-15", gender: "Nu" }).expect(
      200
    )
    expect(saved.body).toMatchObject({ birthDate: "2002-08-15", gender: "Nu" })
    const kept = await patch({ name: "Tên giữ" }).expect(200)
    expect(kept.body).toMatchObject({
      name: "Tên giữ",
      birthDate: "2002-08-15",
      gender: "Nu",
    })
    const cleared = await patch({ birthDate: null, gender: null }).expect(200)
    expect(cleared.body).toMatchObject({ birthDate: null, gender: null })
  })

  it("ảnh đại diện mặc định null, đặt rồi xóa bằng null, không đổi tên và không ảnh hưởng người khác", async () => {
    const http = request(app.getHttpServer())
    const buyer = await token(0)
    const initial = await http
      .get("/api/v1/me")
      .auth(buyer, { type: "bearer" })
      .expect(200)
    expect(initial.body.avatarUrl).toBeNull()
    const url = `https://res.cloudinary.com/${TEST_CLOUD}/image/upload/v1/anha/nguoi-mua/abc/avatar-x1.jpg`
    const set = await http
      .patch("/api/v1/me")
      .auth(buyer, { type: "bearer" })
      .send({ avatarUrl: url })
      .expect(200)
    expect(set.body).toMatchObject({ name: "Tên 0", avatarUrl: url })
    // URL không phải ảnh tạm thì lưu nguyên văn, không gọi Cloudinary.
    expect(cloud.calls).toHaveLength(0)
    await http
      .get("/api/v1/me")
      .auth(buyer, { type: "bearer" })
      .expect(200)
      .expect(({ body }) => expect(body.avatarUrl).toBe(url))
    await http
      .get("/api/v1/me")
      .auth(await token(1), { type: "bearer" })
      .expect(200)
      .expect(({ body }) => expect(body.avatarUrl).toBeNull())
    // Đổi tên không gửi avatarUrl thì giữ ảnh.
    await http
      .patch("/api/v1/me")
      .auth(buyer, { type: "bearer" })
      .send({ name: "Tên mới" })
      .expect(200)
      .expect(({ body }) =>
        expect(body).toMatchObject({ name: "Tên mới", avatarUrl: url })
      )
    const removed = await http
      .patch("/api/v1/me")
      .auth(buyer, { type: "bearer" })
      .send({ avatarUrl: null })
      .expect(200)
    expect(removed.body).toMatchObject({ name: "Tên mới", avatarUrl: null })
    for (const avatarUrl of ["http://x.test/a.jpg", "a b", 1])
      await http
        .patch("/api/v1/me")
        .auth(buyer, { type: "bearer" })
        .send({ avatarUrl })
        .expect(400)
    await http
      .patch("/api/v1/me")
      .auth(await token(2), { type: "bearer" })
      .send({ avatarUrl: url })
      .expect(403)
    expect(accounts[0]!.nguoiMua?.anhDaiDien).toBeNull()
  })

  it("lưu ảnh đại diện tạm thì chuyển vào thư mục ổn định của người mua", async () => {
    const http = request(app.getHttpServer())
    const temp = tempUrl(1n, "avatar/abc123")
    const folder = `anha/nguoi-mua/${buyerMediaToken(TEST_CLOUD_SECRET, 1n)}`
    const saved = await http
      .patch("/api/v1/me")
      .auth(await token(0), { type: "bearer" })
      .send({ avatarUrl: temp })
      .expect(200)
    expect(cloud.calls).toHaveLength(1)
    expect(cloud.calls[0]!.params).toMatchObject({
      from_public_id: "anha/tam/1/avatar/abc123",
    })
    expect(cloud.calls[0]!.params.to_public_id).toMatch(
      new RegExp(`^${folder}/avatar-[a-z0-9]{6}$`)
    )
    expect(saved.body.avatarUrl).toBe(
      `https://res.cloudinary.com/${TEST_CLOUD}/image/upload/v2/${cloud.calls[0]!.params.to_public_id}.jpg`
    )
    expect(saved.body.avatarUrl).not.toContain("/tam/")
    expect(accounts[0]!.nguoiMua?.anhDaiDien).toBe(saved.body.avatarUrl)
    // URL tạm của người mua khác không được chuyển.
    const foreign = tempUrl(2n, "avatar/zzz999")
    await http
      .patch("/api/v1/me")
      .auth(await token(0), { type: "bearer" })
      .send({ avatarUrl: foreign })
      .expect(200)
      .expect(({ body }) => expect(body.avatarUrl).toBe(foreign))
    expect(cloud.calls).toHaveLength(1)
    // Ghi DB lỗi: đổi tên ngược lại, ảnh cũ giữ nguyên.
    failUpdate = true
    await http
      .patch("/api/v1/me")
      .auth(await token(0), { type: "bearer" })
      .send({ avatarUrl: tempUrl(1n, "avatar/def456") })
      .expect(500)
    expect(cloud.calls).toHaveLength(3)
    expect(cloud.calls[2]!.params.to_public_id).toBe("anha/tam/1/avatar/def456")
    expect(accounts[0]!.nguoiMua?.anhDaiDien).toBe(foreign)
  })

  it("chỉ lưu cặp mã tỉnh và xã/phường hợp lệ, sửa địa chỉ trong phạm vi sở hữu", async () => {
    const agent = request(app.getHttpServer())
    const headers = "Bearer " + (await token(3))
    const provinces = await agent.get("/api/v1/locations/provinces").expect(200)
    expect(provinces.body.items).toHaveLength(34)
    expect(provinces.body.items).toContainEqual({
      code: "75",
      name: "Thành phố Đồng Nai",
    })
    const dongNai = await agent
      .get("/api/v1/locations/provinces/75/wards")
      .expect(200)
    expect(dongNai.body.items).toContainEqual({
      code: "26248",
      name: "Phường Trảng Bom",
    })
    const wards = await agent
      .get("/api/v1/locations/provinces/01/wards")
      .expect(200)
    expect(wards.body.items).toContainEqual({
      code: "00004",
      name: "Phường Ba Đình",
    })
    const input = {
      recipientName: "Người nhận",
      phone: "0912345678",
      provinceCode: "01",
      wardCode: "00004",
      detail: "Số 22",
      type: "NhaRieng",
    }
    await agent
      .post("/api/v1/me/addresses")
      .set("Authorization", headers)
      .send({ ...input, provinceCode: "79" })
      .expect(400)
    const created = await agent
      .post("/api/v1/me/addresses")
      .set("Authorization", headers)
      .send(input)
      .expect(201)
    expect(created.body).toMatchObject({
      isDefault: true,
      provinceCode: "01",
      wardCode: "00004",
    })
    const path = "/api/v1/me/addresses/" + created.body.addressId
    await agent
      .patch(path)
      .set("Authorization", "Bearer " + (await token(1)))
      .send(input)
      .expect(404)
    const updated = await agent
      .patch(path)
      .set("Authorization", headers)
      .send({ ...input, detail: "Số 23" })
      .expect(200)
    expect(updated.body).toMatchObject({ isDefault: true, detail: "Số 23" })
    await agent.delete(path).set("Authorization", headers).expect(409)
  })

  it("gửi OTP về email đăng ký, đặt lại một lần và thu hồi access token", async () => {
    const agent = request(app.getHttpServer())
    const start = "/api/v1/auth/password-recovery"
    const reset = "/api/v1/auth/password-reset"
    const before = await token(0)
    await agent.post(start).send({ email: "missing@example.test" }).expect(202)
    expect(mail).toHaveLength(0)
    const email = accounts[0]!.email
    await agent.post(start).send({ email: email.toUpperCase() }).expect(202)
    expect(mail).toHaveLength(1)
    expect(mail[0]!.to).toBe(email)
    const otp = mail[0]!.text.match(/\b\d{6}\b/)?.[0]
    expect(otp).toBeDefined()
    const input = {
      email,
      otp,
      newPassword: "mat-khau-sau-otp",
      confirmPassword: "mat-khau-sau-otp",
    }
    await agent
      .post(reset)
      .send({ ...input, otp: otp === "000000" ? "999999" : "000000" })
      .expect(400)
    await agent
      .post(reset)
      .send({ ...input, confirmPassword: "khong-trung" })
      .expect(400)
    await agent.post(reset).send(input).expect(204)
    await agent.post(reset).send(input).expect(400)
    await agent
      .get("/api/v1/me")
      .set("Authorization", "Bearer " + before)
      .expect(401)
    await agent
      .post("/api/v1/auth/login")
      .send({ email, password: input.newPassword })
      .expect(201)
  })

  it("đăng ký đúng vai trò Seller và chỉ cho Seller đọc, sửa hồ sơ của mình", async () => {
    const http = request(app.getHttpServer())
    const endpoint = "/api/v1/seller/auth/register"
    const form = {
      email: "new-seller@example.test",
      phone: "0909999999",
      password: "seller-password",
    }
    await http
      .post(endpoint)
      .send({ ...form, role: "NhanVien" })
      .expect(400)
    const registered = await http.post(endpoint).send(form).expect(201)
    expect(registered.body).toMatchObject({
      email: form.email,
      role: "NguoiBan",
    })
    await http
      .post(endpoint)
      .send({ ...form, email: form.email.toUpperCase() })
      .expect(409)
    const login = await http
      .post("/api/v1/auth/login")
      .send({ email: form.email, password: form.password })
      .expect(201)
    const path = "/api/v1/seller/me"
    await http.get(path).expect(401)
    await http
      .get(path)
      .auth(await token(0), { type: "bearer" })
      .expect(403)
    const before = await http
      .get(path)
      .auth(login.body.accessToken, { type: "bearer" })
      .expect(200)
    expect(before.body).toMatchObject({
      id: registered.body.id,
      phone: form.phone,
    })
    await http
      .patch(path)
      .auth(login.body.accessToken, { type: "bearer" })
      .send({ name: "Tên mới", email: "fake@example.test" })
      .expect(400)
    const updated = await http
      .patch(path)
      .auth(login.body.accessToken, { type: "bearer" })
      .send({ name: "Tên mới" })
      .expect(200)
    expect(updated.body).toMatchObject({ name: "Tên mới", email: form.email })
    await http
      .patch(path)
      .auth(login.body.accessToken, { type: "bearer" })
      .send({ name: "Tên mới", birthDate: "2999-01-01" })
      .expect(400)
    const withBirth = await http
      .patch(path)
      .auth(login.body.accessToken, { type: "bearer" })
      .send({ name: "Tên mới", birthDate: "1990-05-20", gender: "Nam" })
      .expect(200)
    expect(withBirth.body).toMatchObject({
      birthDate: "1990-05-20",
      gender: "Nam",
    })
    expect(accounts[2]!.hoTen).toBe("Tên 2")
  })

  it("đổi mật khẩu Seller và thực hiện OTP riêng theo vai trò", async () => {
    const http = request(app.getHttpServer())
    const seller = accounts[2]!
    const before = await token(2)
    const currentPassword = "seller-current"
    seller.matKhauHash = await new PasswordService().hash(currentPassword)
    const changed = {
      currentPassword,
      newPassword: "seller-updated",
      confirmPassword: "seller-updated",
    }
    await http
      .post("/api/v1/seller/me/password")
      .auth(before, { type: "bearer" })
      .send({ ...changed, currentPassword: "invalid" })
      .expect(400)
    await http
      .post("/api/v1/seller/me/password")
      .auth(before, { type: "bearer" })
      .send(changed)
      .expect(204)
    await http
      .get("/api/v1/seller/me")
      .auth(before, { type: "bearer" })
      .expect(401)
    const email = seller.email
    const previousMail = mail.length
    await http
      .post("/api/v1/seller/auth/password-recovery")
      .send({ email: accounts[0]!.email })
      .expect(202)
    expect(mail).toHaveLength(previousMail)
    await http
      .post("/api/v1/seller/auth/password-recovery")
      .send({ email })
      .expect(202)
    const delivery = mail.at(-1)!
    expect(delivery.to).toBe(email)
    const otp = delivery.text.match(/\b\d{6}\b/)?.[0]
    const reset = {
      email,
      otp,
      newPassword: "seller-recovered",
      confirmPassword: "seller-recovered",
    }
    await http.post("/api/v1/auth/password-reset").send(reset).expect(400)
    await http
      .post("/api/v1/seller/auth/password-reset")
      .send(reset)
      .expect(204)
    await http
      .post("/api/v1/seller/auth/password-reset")
      .send(reset)
      .expect(400)
    await http
      .post("/api/v1/auth/login")
      .send({ email, password: reset.newPassword })
      .expect(201)
  })
})
