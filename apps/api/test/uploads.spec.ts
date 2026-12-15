import "reflect-metadata"
import type { INestApplication } from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import { Reflector } from "@nestjs/core"
import { createHash } from "node:crypto"
import request from "supertest"
import { UploadsCreateUploadSignatureResponse } from "../../../packages/api-contract/src/generated/admin.js"
import { ShopUploadsCreateUploadSignatureResponse } from "../../../packages/api-contract/src/generated/shop.js"
import {
  normalizeStoredUrl,
  signDeliveryUrl,
  signUploadParams,
  verifyNotificationSignature,
} from "../src/common/cloudinary-url.js"
import { buyerMediaToken, slugify } from "../src/common/media-path.js"
import { HomepagePermissionsGuard } from "../src/modules/homepage/homepage-permissions.guard.js"
import { CloudinaryConfigService } from "../src/modules/media/cloudinary-config.service.js"
import { MediaService } from "../src/modules/media/media.service.js"
import {
  AdminUploadsController,
  CloudinaryNotificationsController,
  ShopUploadsController,
} from "../src/modules/uploads/uploads.controller.js"
import { UploadsService } from "../src/modules/uploads/uploads.service.js"
import {
  cloudinaryEnv,
  fakeCloudinary,
  TEST_CLOUD,
  TEST_CLOUD_SECRET,
  tempUrl,
} from "./media-test.js"
import { FakeDb } from "./shop-fake-db.js"
import { createShopApp } from "./shop-test-app.js"

// Ký tải trực tiếp lên Cloudinary, thư mục theo mã nghiệp vụ, chuyển ảnh tạm khi
// lưu và URL giao có chữ ký cho ảnh CCCD riêng tư.

const BUYER = 1n
const SELLER = 2n
const OTHER_BUYER = 3n
const OTHER_SELLER = 4n
const ADMIN = 10n
const OPERATOR = 11n
const MODERATOR = 12n

const user = (idNguoiDung: bigint, vaiTro: string) => ({
  idNguoiDung,
  vaiTro,
  trangThai: "HoatDong",
  authVersion: 0,
})
const seed = () => ({
  nguoiDung: [
    user(BUYER, "NguoiMua"),
    user(SELLER, "NguoiBan"),
    user(OTHER_BUYER, "NguoiMua"),
    user(OTHER_SELLER, "NguoiBan"),
    user(ADMIN, "NhanVien"),
    user(OPERATOR, "NhanVien"),
    user(MODERATOR, "NhanVien"),
  ],
  nhanVienSan: [
    { idNhanVien: ADMIN, chucVu: "QuanTriVien" },
    { idNhanVien: OPERATOR, chucVu: "NhanVienVanHanh" },
    { idNhanVien: MODERATOR, chucVu: "KiemDuyetVien" },
  ],
  cuaHang: [
    { idCuaHang: 10n, idNguoiBan: SELLER, maShop: "CH10" },
    { idCuaHang: 11n, idNguoiBan: OTHER_SELLER, maShop: "CH11" },
  ],
  sanPham: [
    { idSanPham: 100n, maSanPham: "SP100", idCuaHang: 10n, deletedAt: null },
    { idSanPham: 101n, maSanPham: "SP101", idCuaHang: 11n, deletedAt: null },
  ],
  videoNgan: [{ idVideo: 500n, idCuaHang: 10n }],
  donHang: [{ idDonHang: 50n, maDonHang: "DH50", idNguoiMua: BUYER }],
  donHangRieng: [{ idDonHang: 50n, idCuaHang: 10n, maDonHangRieng: "DS50" }],
  hoanHang: [{ idDonHang: 50n, idCuaHang: 10n, maHoanHang: "HH50" }],
  tranhChap: [{ idDonHang: 50n, idCuaHang: 10n, maTranhChap: "TC50" }],
  baoCao: [{ idBaoCao: 70n, maBaoCao: "BC70", idNguoiMua: BUYER }],
  khieuNai: [
    { idKhieuNai: 80n, idNguoiGui: BUYER, idDonHang: 50n, idCuaHang: 10n },
  ],
})

describe("Thuật toán chữ ký Cloudinary", () => {
  it("ký tham số tải lên đúng vector trong tài liệu Cloudinary", () => {
    // Ví dụ tài liệu "Generating authentication signatures", secret "abcd".
    expect(
      signUploadParams(
        {
          timestamp: 1315060510,
          public_id: "sample_image",
          eager: "w_400,h_300,c_pad|w_260,h_200,c_crop",
          file: "ignored",
          api_key: "ignored",
          cloud_name: "ignored",
          resource_type: "ignored",
        },
        "abcd"
      )
    ).toBe("bfd09f95f331f558cbd1320e67aa8d488770583e")
  })

  it("ký URL giao theo vector của SDK Cloudinary (version không tham gia chữ ký)", () => {
    const config = { cloudName: "test123", apiKey: "a", apiSecret: "b" }
    const base = "https://res.cloudinary.com/test123/image/authenticated"
    expect(signDeliveryUrl(`${base}/v1234/image.jpg`, config)).toBe(
      `${base}/s----SjmNDA--/v1234/image.jpg`
    )
    expect(
      signDeliveryUrl(`${base}/c_crop,h_20,w_10/v1234/image.jpg`, config)
    ).toBe(`${base}/s--Ai4Znfl3--/c_crop,h_20,w_10/v1234/image.jpg`)
    // Ký lại URL đã có chữ ký (cũ hoặc sai) cho cùng kết quả.
    expect(
      signDeliveryUrl(`${base}/s--AAAAAAAA--/v1234/image.jpg`, config)
    ).toBe(`${base}/s----SjmNDA--/v1234/image.jpg`)
  })

  it("chỉ ký ảnh authenticated của đúng cloud, giữ nguyên URL khác", () => {
    const config = { cloudName: "test123", apiKey: "a", apiSecret: "b" }
    for (const url of [
      "/cccd/front.jpg",
      "https://cdn.example.test/cccd/front.jpg",
      "https://res.cloudinary.com/test123/image/upload/v1234/image.jpg",
      "https://res.cloudinary.com/other/image/authenticated/v1234/image.jpg",
      "http://res.cloudinary.com/test123/image/authenticated/v1234/image.jpg",
      "https://res.cloudinary.com/test123/image/authenticated/v1234/a.jpg?x=1",
    ])
      expect(signDeliveryUrl(url, config)).toBe(url)
    const url =
      "https://res.cloudinary.com/test123/image/authenticated/v1234/image.jpg"
    expect(signDeliveryUrl(url, null)).toBe(url)
  })

  it("chuẩn hóa URL lưu trữ bằng cách bỏ chữ ký s--…--", () => {
    const base = "https://res.cloudinary.com/test123/image/authenticated"
    expect(normalizeStoredUrl(`${base}/s----SjmNDA--/v1234/image.jpg`)).toBe(
      `${base}/v1234/image.jpg`
    )
    expect(
      normalizeStoredUrl(
        "https://res.cloudinary.com/demo/image/upload/s--Ai4Znfl3--/c_crop,h_20,w_10/v1234/image.jpg"
      )
    ).toBe(
      "https://res.cloudinary.com/demo/image/upload/c_crop,h_20,w_10/v1234/image.jpg"
    )
    for (const url of [
      `${base}/v1234/image.jpg`,
      "/cccd/front.jpg",
      "https://cdn.example.test/s--AAAAAAAA--/a.jpg",
      "not a url",
    ])
      expect(normalizeStoredUrl(url)).toBe(url)
  })

  it("slug ASCII không dấu cho tên file", () => {
    expect(slugify("Màu nâu  Đậm!")).toBe("mau-nau-dam")
    expect(slugify("  ")).toBe("")
    expect(slugify("a".repeat(50))).toHaveLength(40)
  })
})

describe("Chuyển ảnh tạm khi lưu (MediaService)", () => {
  const setup = (configured = true) => {
    const cloud = fakeCloudinary()
    const media = new MediaService(
      new CloudinaryConfigService(
        new ConfigService(configured ? cloudinaryEnv : {})
      ),
      cloud.fetch
    )
    return { cloud, media }
  }

  it("đổi tên URL tạm của chính người dùng bằng rename có chữ ký", async () => {
    const { cloud, media } = setup()
    const url = tempUrl(7, "evidence/abc123")
    const { resolve } = await media.finalizeMedia("7", [
      { url, to: "anha/ho-so/HH1/bang-chung-1" },
    ])
    expect(cloud.calls).toHaveLength(1)
    const [call] = cloud.calls
    expect(call!.url).toBe(
      `https://api.cloudinary.com/v1_1/${TEST_CLOUD}/image/rename`
    )
    const { params } = call!
    expect(params).toMatchObject({
      from_public_id: "anha/tam/7/evidence/abc123",
      overwrite: "false",
      type: "upload",
      api_key: "test-key",
    })
    expect(params.to_public_id).toMatch(
      /^anha\/ho-so\/HH1\/bang-chung-1-[a-z0-9]{6}$/
    )
    // Chữ ký tính lại từ chuỗi viết tay theo tài liệu Cloudinary.
    expect(params.signature).toBe(
      createHash("sha1")
        .update(
          `from_public_id=${params.from_public_id}&overwrite=false&timestamp=${params.timestamp}&to_public_id=${params.to_public_id}&type=upload` +
            TEST_CLOUD_SECRET
        )
        .digest("hex")
    )
    expect(resolve(url)).toBe(
      `https://res.cloudinary.com/${TEST_CLOUD}/image/upload/v2/${params.to_public_id}.jpg`
    )
    expect(resolve("/khac.jpg")).toBe("/khac.jpg")
    expect(resolve(null)).toBeNull()
  })

  it("giữ nguyên URL không phải ảnh tạm của người dùng hoặc khi chưa cấu hình", async () => {
    const { cloud, media } = setup()
    const urls = [
      tempUrl(8, "evidence/x"), // ảnh tạm của người khác
      `https://res.cloudinary.com/${TEST_CLOUD}/image/upload/v1/anha/ho-so/HH1/a.jpg`,
      "https://res.cloudinary.com/other/image/upload/v1/anha/tam/7/a.jpg",
      "https://cdn.example.test/anha/tam/7/a.jpg",
      "/uploads/a.jpg",
    ]
    const { resolve } = await media.finalizeMedia("7", [
      ...urls.map((url) => ({ url, to: "anha/ho-so/HH1/bang-chung" })),
      { url: null, to: "x" },
      { url: undefined, to: "x" },
    ])
    expect(cloud.calls).toHaveLength(0)
    for (const url of urls) expect(resolve(url)).toBe(url)

    const bare = setup(false)
    const done = await bare.media.finalizeMedia("7", [
      { url: tempUrl(7, "a"), to: "anha/x" },
    ])
    expect(bare.cloud.calls).toHaveLength(0)
    expect(done.resolve(tempUrl(7, "a"))).toBe(tempUrl(7, "a"))
  })

  it("Cloudinary lỗi thì giữ URL tạm, không làm hỏng thao tác lưu", async () => {
    const { cloud, media } = setup()
    cloud.fail = true
    const url = tempUrl(7, "a")
    const saved = await media.commit(7n, [{ url, to: "anha/x" }], (resolve) =>
      Promise.resolve(resolve(url))
    )
    expect(saved).toBe(url)
    expect(cloud.calls).toHaveLength(1)
  })

  it("ghi DB lỗi thì đổi tên ngược lại và ném lỗi gốc", async () => {
    const { cloud, media } = setup()
    const url = tempUrl(7, "a")
    await expect(
      media.commit(7n, [{ url, to: "anha/x" }], () =>
        Promise.reject(new Error("db"))
      )
    ).rejects.toThrow("db")
    expect(cloud.calls).toHaveLength(2)
    expect(cloud.calls[1]!.params).toMatchObject({
      from_public_id: cloud.calls[0]!.params.to_public_id,
      to_public_id: "anha/tam/7/a",
    })
  })
})

describe("Giới hạn dung lượng tải lên (BM-10)", () => {
  const MB = 1024 * 1024
  const setup = () => {
    const cloud = fakeCloudinary()
    const media = new MediaService(
      new CloudinaryConfigService(new ConfigService(cloudinaryEnv)),
      cloud.fetch
    )
    return { cloud, media }
  }
  const sign = (body: string, timestamp: number) =>
    createHash("sha1")
      .update(body + timestamp + TEST_CLOUD_SECRET)
      .digest("hex")

  it("kiểm tra chữ ký thông báo đúng vector tài liệu Cloudinary", () => {
    // Ví dụ "Verifying notification signatures": thân, timestamp 1315060510, secret abcd.
    expect(
      verifyNotificationSignature(
        "{public_id: 'sample'}",
        "1315060510",
        "25f7e91709c858b97d688ce8da799dedb290d9ef",
        "abcd",
        1315060510 + 60
      )
    ).toBe(true)
    // Quá 2 giờ, thiếu hoặc sai chữ ký đều bị từ chối.
    expect(
      verifyNotificationSignature(
        "{public_id: 'sample'}",
        "1315060510",
        "25f7e91709c858b97d688ce8da799dedb290d9ef",
        "abcd",
        1315060510 + 2 * 3600 + 1
      )
    ).toBe(false)
    expect(
      verifyNotificationSignature(
        "{}",
        "1315060510",
        undefined,
        "abcd",
        1315060510
      )
    ).toBe(false)
    expect(
      verifyNotificationSignature("{}", "1315060510", "zz", "abcd", 1315060510)
    ).toBe(false)
  })

  it("lưu ảnh tạm vượt 5 MB: xóa tệp, hoàn tác tệp đã chuyển và trả 400 FILE_TOO_LARGE", async () => {
    const { cloud, media } = setup()
    cloud.bytes = (from) => (from.endsWith("/lon") ? 5 * MB + 1 : 5 * MB)
    const small = tempUrl(7, "nho")
    const large = tempUrl(7, "lon")
    let written = false
    const write = async () => {
      written = true
      return "ok"
    }
    await expect(
      media.commit(
        7n,
        [
          { url: small, to: "anha/x/anh-1" },
          { url: large, to: "anha/x/anh-2" },
        ],
        write
      )
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: "FILE_TOO_LARGE" }),
    })
    expect(written).toBe(false)
    const [first, second, destroy, revert] = cloud.calls
    expect(destroy!.url).toBe(
      `https://api.cloudinary.com/v1_1/${TEST_CLOUD}/image/destroy`
    )
    expect(destroy!.params).toMatchObject({
      public_id: second!.params.to_public_id,
      type: "upload",
      invalidate: "true",
    })
    expect(destroy!.params.signature).toBe(
      signUploadParams(
        {
          invalidate: "true",
          public_id: destroy!.params.public_id!,
          timestamp: destroy!.params.timestamp!,
          type: "upload",
        },
        TEST_CLOUD_SECRET
      )
    )
    // Ảnh nhỏ đã chuyển được đổi tên về lại thư mục tạm để client gửi lại.
    expect(revert!.params).toMatchObject({
      from_public_id: first!.params.to_public_id,
      to_public_id: "anha/tam/7/nho",
    })
    expect(cloud.calls).toHaveLength(4)
  })

  it("thông báo tải lên vượt giới hạn có chữ ký hợp lệ thì xóa tệp", async () => {
    const { cloud, media } = setup()
    const now = new Date("2026-12-16T00:00:00Z")
    const ts = Math.floor(now.getTime() / 1000)
    const body = JSON.stringify({
      notification_type: "upload",
      public_id: "anha/cua-hang/CH10/san-pham/SP100/anh-abc123",
      resource_type: "image",
      type: "upload",
      bytes: 5 * MB + 1,
    })
    await expect(
      media.handleUploadNotification(body, String(ts), sign(body, ts), now)
    ).resolves.toBe(true)
    expect(cloud.calls).toHaveLength(1)
    expect(cloud.calls[0]!.url).toBe(
      `https://api.cloudinary.com/v1_1/${TEST_CLOUD}/image/destroy`
    )
    expect(cloud.calls[0]!.params.public_id).toBe(
      "anha/cua-hang/CH10/san-pham/SP100/anh-abc123"
    )
  })

  it("giữ tệp đúng giới hạn, ngoài thư mục anha/ hoặc không phải thông báo upload", async () => {
    const { cloud, media } = setup()
    const now = new Date("2026-12-16T00:00:00Z")
    const ts = Math.floor(now.getTime() / 1000)
    for (const payload of [
      { resource_type: "image", bytes: 5 * MB, public_id: "anha/a" },
      { resource_type: "video", bytes: 50 * MB, public_id: "anha/v" },
      { resource_type: "image", bytes: 9 * MB, public_id: "khac/a" },
      {
        resource_type: "image",
        bytes: 9 * MB,
        public_id: "anha/a",
        notification_type: "rename",
      },
    ]) {
      const body = JSON.stringify({ notification_type: "upload", ...payload })
      await expect(
        media.handleUploadNotification(body, String(ts), sign(body, ts), now)
      ).resolves.toBe(false)
    }
    expect(cloud.calls).toHaveLength(0)
  })

  it("chữ ký thông báo sai hoặc chưa cấu hình Cloudinary trả 401", async () => {
    const { cloud, media } = setup()
    const now = new Date("2026-12-16T00:00:00Z")
    const ts = Math.floor(now.getTime() / 1000)
    const body = JSON.stringify({
      notification_type: "upload",
      public_id: "anha/a",
      resource_type: "image",
      bytes: 9 * MB,
    })
    await expect(
      media.handleUploadNotification(body, String(ts), sign("{}", ts), now)
    ).rejects.toMatchObject({ status: 401 })
    const bare = new MediaService(
      new CloudinaryConfigService(new ConfigService({})),
      cloud.fetch
    )
    await expect(
      bare.handleUploadNotification(body, String(ts), sign(body, ts), now)
    ).rejects.toMatchObject({ status: 401 })
    expect(cloud.calls).toHaveLength(0)
  })
})

describe("Endpoint thông báo Cloudinary và notification_url trong chữ ký", () => {
  const NOTIFY = "https://api.anha.test/api/v1/uploads/cloudinary-notification"
  const cloud = fakeCloudinary()
  let app: INestApplication
  let sellerToken: string
  const fake = new FakeDb()

  beforeAll(async () => {
    const created = await createShopApp(
      fake,
      [ShopUploadsController, CloudinaryNotificationsController],
      [UploadsService],
      { ...cloudinaryEnv, CLOUDINARY_NOTIFICATION_URL: NOTIFY },
      cloud.fetch
    )
    app = created.app
    sellerToken = await created.token(SELLER, "NguoiBan")
  })
  beforeEach(() => {
    fake.tables = seed()
    cloud.calls.length = 0
  })
  afterAll(async () => {
    await app?.close()
  })

  it("ký notification_url vào quyền tải lên và trả về cho client", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/uploads/signature")
      .set("Authorization", sellerToken)
      .send({ purpose: "product-image", productCode: "SP100" })
      .expect(200)
    const body = ShopUploadsCreateUploadSignatureResponse.parse(res.body)
    expect(body.notificationUrl).toBe(NOTIFY)
    expect(body.signature).toBe(
      createHash("sha1")
        .update(
          `allowed_formats=jpg,jpeg,png,webp&notification_url=${NOTIFY}&public_id=${body.publicId}&timestamp=${body.timestamp}&type=upload` +
            TEST_CLOUD_SECRET
        )
        .digest("hex")
    )
  })

  it("nhận thông báo qua HTTP: sai chữ ký 401, tệp quá cỡ bị xóa và trả 204", async () => {
    const body = JSON.stringify({
      notification_type: "upload",
      public_id: "anha/cua-hang/CH10/video/500/video-abc123",
      resource_type: "video",
      type: "upload",
      bytes: 50 * 1024 * 1024 + 1,
    })
    const ts = Math.floor(Date.now() / 1000)
    const post = () =>
      request(app.getHttpServer())
        .post("/api/v1/uploads/cloudinary-notification")
        .set("Content-Type", "application/json")
        .set("X-Cld-Timestamp", String(ts))
    await post().set("X-Cld-Signature", "0".repeat(40)).send(body).expect(401)
    await post().send(body).expect(401)
    expect(cloud.calls).toHaveLength(0)
    await post()
      .set(
        "X-Cld-Signature",
        createHash("sha1")
          .update(body + ts + TEST_CLOUD_SECRET)
          .digest("hex")
      )
      .send(body)
      .expect(204)
    expect(cloud.calls).toHaveLength(1)
    expect(cloud.calls[0]!.url).toBe(
      `https://api.cloudinary.com/v1_1/${TEST_CLOUD}/video/destroy`
    )
  })
})

describe("API ký tải lên Cloudinary", () => {
  let app: INestApplication
  let bare: INestApplication
  let fake: FakeDb
  const tokens = new Map<bigint, string>()
  const now = Math.floor(Date.now() / 1000)

  const controllers = [ShopUploadsController, AdminUploadsController]
  const providers = [UploadsService, HomepagePermissionsGuard, Reflector]

  beforeAll(async () => {
    fake = new FakeDb()
    const created = await createShopApp(
      fake,
      controllers,
      providers,
      cloudinaryEnv
    )
    app = created.app
    for (const id of [BUYER, OTHER_BUYER])
      tokens.set(id, await created.token(id))
    for (const id of [SELLER, OTHER_SELLER])
      tokens.set(id, await created.token(id, "NguoiBan"))
    for (const id of [ADMIN, OPERATOR, MODERATOR])
      tokens.set(id, await created.token(id, "NhanVien"))
    // Ứng dụng thứ hai không có khóa Cloudinary.
    bare = (await createShopApp(fake, controllers, providers)).app
  })
  beforeEach(() => {
    fake.tables = seed()
  })
  afterAll(async () => {
    await app?.close()
    await bare?.close()
  })

  const shop = (body: unknown, id?: bigint, target = app) => {
    const call = request(target.getHttpServer()).post(
      "/api/v1/uploads/signature"
    )
    if (id) call.set("Authorization", tokens.get(id)!)
    return call.send(
      typeof body === "string" || body === undefined
        ? { purpose: body }
        : (body as object)
    )
  }
  const admin = (body: unknown, id?: bigint, target = app) => {
    const call = request(target.getHttpServer()).post(
      "/api/v1/admin/uploads/signature"
    )
    if (id) call.set("Authorization", tokens.get(id)!)
    return call.send(body as object)
  }
  /** public_id ký thành công theo body. */
  const signed = async (body: unknown, id: bigint) =>
    (await shop(body, id).expect(200)).body.publicId as string

  /** Tính lại chữ ký từ chuỗi viết tay theo tài liệu Cloudinary. */
  const expectedSignature = (body: {
    allowedFormats: string[]
    publicId: string
    timestamp: number
    deliveryType: string
  }) =>
    createHash("sha1")
      .update(
        `allowed_formats=${body.allowedFormats.join(",")}&public_id=${body.publicId}&timestamp=${body.timestamp}&type=${body.deliveryType}` +
          TEST_CLOUD_SECRET
      )
      .digest("hex")

  it("yêu cầu đăng nhập", async () => {
    await shop("evidence").expect(401)
    await admin({ purpose: "homepage-media" }).expect(401)
  })

  it("không có ngữ cảnh: ký vào thư mục tạm của người dùng", async () => {
    const { body } = await shop("product-image", SELLER).expect(200)
    expect(
      ShopUploadsCreateUploadSignatureResponse.safeParse(body).success
    ).toBe(true)
    expect(body).toMatchObject({
      uploadUrl: `https://api.cloudinary.com/v1_1/${TEST_CLOUD}/image/upload`,
      cloudName: TEST_CLOUD,
      apiKey: "test-key",
      resourceType: "image",
      deliveryType: "upload",
      allowedFormats: ["jpg", "jpeg", "png", "webp"],
      maxBytes: 5 * 1024 * 1024,
    })
    expect(body.publicId).toMatch(/^anha\/tam\/2\/product-image\/[a-z0-9]{6}$/)
    expect(Math.abs(body.timestamp - now)).toBeLessThan(60)
    expect(body.signature).toBe(expectedSignature(body))
    expect(JSON.stringify(body)).not.toContain(TEST_CLOUD_SECRET)
  })

  it("video dùng endpoint video, mp4/webm và giới hạn 50 MB", async () => {
    const { body } = await shop("video", SELLER).expect(200)
    expect(body).toMatchObject({
      uploadUrl: `https://api.cloudinary.com/v1_1/${TEST_CLOUD}/video/upload`,
      resourceType: "video",
      deliveryType: "upload",
      allowedFormats: ["mp4", "webm"],
      maxBytes: 50 * 1024 * 1024,
    })
    expect(body.signature).toBe(expectedSignature(body))
  })

  it("ảnh CCCD vào thư mục riêng của người bán, type authenticated", async () => {
    const { body } = await shop(
      { purpose: "identity", name: "Mặt trước" },
      SELLER
    ).expect(200)
    expect(body.deliveryType).toBe("authenticated")
    expect(body.publicId).toMatch(
      /^anha\/nguoi-ban\/2\/cccd-mat-truoc-[a-z0-9]{6}$/
    )
    expect(body.signature).toBe(expectedSignature(body))
  })

  it("người bán ký thẳng thư mục cuối của gian hàng, sản phẩm và video mình sở hữu", async () => {
    expect(
      await signed({ purpose: "store-image", storeCode: "ch10" }, SELLER)
    ).toMatch(/^anha\/cua-hang\/CH10\/anh-cua-hang\/anh-[a-z0-9]{6}$/)
    expect(
      await signed(
        { purpose: "store-banner", storeCode: "CH10", name: "Khuyến mãi Tết" },
        SELLER
      )
    ).toMatch(
      /^anha\/cua-hang\/CH10\/banner\/banner-khuyen-mai-tet-[a-z0-9]{6}$/
    )
    expect(
      await signed({ purpose: "product-image", productCode: "SP100" }, SELLER)
    ).toMatch(/^anha\/cua-hang\/CH10\/san-pham\/SP100\/anh-[a-z0-9]{6}$/)
    expect(
      await signed(
        {
          purpose: "variant-image",
          productCode: "SP100",
          storeCode: "CH10",
          name: "Màu nâu",
        },
        SELLER
      )
    ).toMatch(
      /^anha\/cua-hang\/CH10\/san-pham\/SP100\/bien-the-mau-nau-[a-z0-9]{6}$/
    )
    expect(await signed({ purpose: "video", videoId: "500" }, SELLER)).toMatch(
      /^anha\/cua-hang\/CH10\/video\/500\/video-[a-z0-9]{6}$/
    )
    expect(
      await signed({ purpose: "video-cover", videoId: "500" }, SELLER)
    ).toMatch(/^anha\/cua-hang\/CH10\/video\/500\/anh-bia-[a-z0-9]{6}$/)
  })

  it("ngữ cảnh không thuộc người gọi trả 404", async () => {
    for (const body of [
      { purpose: "store-image", storeCode: "CH11" },
      { purpose: "store-image", storeCode: "CH404" },
      { purpose: "product-image", productCode: "SP101" },
      { purpose: "product-image", productCode: "SP100", storeCode: "CH11" },
      { purpose: "video", videoId: "501" },
    ])
      await shop(body, SELLER)
        .expect(404)
        .expect(({ body }) => expect(body.error.code).toBe("NOT_FOUND"))
    await shop({ purpose: "video", videoId: "500" }, OTHER_SELLER).expect(404)
  })

  it("bằng chứng theo mã hồ sơ: người mua là chủ, người bán chỉ hoàn hàng/tranh chấp", async () => {
    for (const code of ["HH50", "tc50", "BC70", "DS50-1"])
      expect(
        await signed({ purpose: "evidence", caseCode: code }, BUYER)
      ).toMatch(
        new RegExp(`^anha/ho-so/${code.toUpperCase()}/bang-chung-[a-z0-9]{6}$`)
      )
    for (const code of ["HH50", "TC50"])
      expect(
        await signed({ purpose: "evidence", caseCode: code }, SELLER)
      ).toMatch(new RegExp(`^anha/ho-so/${code}/bang-chung-[a-z0-9]{6}$`))
    for (const code of ["HH50", "BC70", "DS50-1"])
      await shop({ purpose: "evidence", caseCode: code }, OTHER_BUYER).expect(
        404
      )
    await shop({ purpose: "evidence", caseCode: "DS50-2" }, BUYER).expect(404)
    for (const code of ["BC70", "DS50-1"])
      await shop({ purpose: "evidence", caseCode: code }, SELLER).expect(404)
    await shop({ purpose: "evidence", caseCode: "TC50" }, OTHER_SELLER).expect(
      404
    )
  })

  it("ảnh đánh giá theo mã đơn shop của người mua", async () => {
    expect(
      await signed({ purpose: "review-image", orderCode: "DS50" }, BUYER)
    ).toMatch(/^anha\/danh-gia\/DS50\/anh-[a-z0-9]{6}$/)
    await shop(
      { purpose: "review-image", orderCode: "DS50" },
      OTHER_BUYER
    ).expect(404)
  })

  it("trường ngữ cảnh không thuộc purpose trả 400", async () => {
    for (const body of [
      { purpose: "product-image", caseCode: "HH50" },
      { purpose: "identity", storeCode: "CH10" },
      { purpose: "store-image", productCode: "SP100" },
    ])
      await shop(body, SELLER)
        .expect(400)
        .expect(({ body }) =>
          expect(body.error.code).toBe("UPLOAD_CONTEXT_MISMATCH")
        )
    await shop({ purpose: "review-image", caseCode: "HH50" }, BUYER).expect(400)
  })

  it("người mua chỉ dùng evidence, review-image và avatar", async () => {
    for (const purpose of ["evidence", "review-image"]) {
      const publicId = await signed(purpose, BUYER)
      expect(publicId).toMatch(new RegExp(`^anha/tam/1/${purpose}/`))
    }
    for (const purpose of [
      "store-image",
      "store-banner",
      "product-image",
      "variant-image",
      "video",
      "video-cover",
      "identity",
    ])
      await shop(purpose, BUYER)
        .expect(403)
        .expect(({ body }) => expect(body.error.code).toBe("FORBIDDEN"))
  })

  it("ảnh đại diện người mua vào thư mục ổn định theo tài khoản, không lộ ID số", async () => {
    const first = await signed("avatar", BUYER)
    const again = await signed("avatar", BUYER)
    const other = await signed("avatar", OTHER_BUYER)
    const folder = `anha/nguoi-mua/${buyerMediaToken(TEST_CLOUD_SECRET, BUYER)}`
    expect(first).toMatch(/^anha\/nguoi-mua\/[0-9a-f]{12}\/avatar-[a-z0-9]{6}$/)
    expect(first.startsWith(`${folder}/`)).toBe(true)
    expect(again.startsWith(`${folder}/`)).toBe(true)
    expect(again).not.toBe(first)
    expect(other.startsWith(`${folder}/`)).toBe(false)
    // Không đoạn nào của đường dẫn là ID số của người mua.
    for (const path of [first, other])
      expect(path.split("/")).not.toEqual(
        expect.arrayContaining([String(BUYER), String(OTHER_BUYER)])
      )
    await shop({ purpose: "avatar", orderCode: "DS50" }, BUYER)
      .expect(400)
      .expect(({ body }) =>
        expect(body.error.code).toBe("UPLOAD_CONTEXT_MISMATCH")
      )
    await shop("avatar", SELLER)
      .expect(403)
      .expect(({ body }) => expect(body.error.code).toBe("FORBIDDEN"))
    await shop("avatar", ADMIN).expect(403)
  })

  it("người bán không dùng review-image; nhân viên không dùng endpoint shop", async () => {
    await shop("review-image", SELLER).expect(403)
    await shop("evidence", SELLER).expect(200)
    await shop("evidence", ADMIN).expect(403)
  })

  it("purpose sai hoặc trường lạ trả 400", async () => {
    await shop("homepage-media", SELLER).expect(400)
    await shop(undefined, SELLER).expect(400)
    await shop({ purpose: "evidence", folder: "khac" }, SELLER).expect(400)
    await shop({ purpose: "evidence", name: "" }, SELLER).expect(400)
    await admin({ purpose: "evidence" }, ADMIN).expect(400)
  })

  it("admin ký ảnh trang chủ khi có quyền sửa trang chủ", async () => {
    for (const id of [ADMIN, OPERATOR]) {
      const { body } = await admin(
        { purpose: "homepage-media", name: "Sale mùa hè" },
        id
      ).expect(200)
      expect(UploadsCreateUploadSignatureResponse.safeParse(body).success).toBe(
        true
      )
      expect(body).toMatchObject({
        resourceType: "image",
        deliveryType: "upload",
      })
      expect(body.publicId).toMatch(
        /^anha\/trang-chu\/banner-sale-mua-he-[a-z0-9]{6}$/
      )
      expect(body.signature).toBe(expectedSignature(body))
    }
    await admin({ purpose: "homepage-media" }, MODERATOR).expect(403)
    await admin({ purpose: "homepage-media" }, SELLER).expect(403)
    await admin({ purpose: "homepage-media" }, BUYER).expect(403)
  })

  it("thiếu cấu hình Cloudinary trả 503 UPLOAD_UNAVAILABLE", async () => {
    await shop("evidence", BUYER, bare)
      .expect(503)
      .expect(({ body }) => expect(body.error.code).toBe("UPLOAD_UNAVAILABLE"))
    await admin({ purpose: "homepage-media" }, ADMIN, bare)
      .expect(503)
      .expect(({ body }) => expect(body.error.code).toBe("UPLOAD_UNAVAILABLE"))
    // Kiểm tra quyền vẫn chạy trước kiểm tra cấu hình.
    await shop("identity", BUYER, bare).expect(403)
    await shop("evidence", undefined, bare).expect(401)
  })
})
