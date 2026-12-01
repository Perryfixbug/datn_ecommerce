import "reflect-metadata"
import type { INestApplication } from "@nestjs/common"
import { createHash } from "node:crypto"
import request from "supertest"
import {
  SellerOwnerProfileGetOwnerProfileResponse,
  SellerStoresGetStoreResponse,
} from "../../../packages/api-contract/src/generated/shop.js"
import { Prisma } from "../generated/prisma/client.js"
import {
  SellerOwnerProfileController,
  SellerStoreSubmissionController,
} from "../src/modules/seller-account/seller-account.controller.js"
import { SellerStoreRegistrationService } from "../src/modules/seller-account/seller-store-registration.service.js"
import { SellerStoreSubmissionService } from "../src/modules/seller-account/seller-store-submission.service.js"
import { SellerStoresController } from "../src/modules/seller-account/seller-stores.controller.js"
import { SellerStoresService } from "../src/modules/seller-account/seller-stores.service.js"
import { StoreOrderClosureService } from "../src/modules/seller-orders/store-order-closure.service.js"
import { PublicStoreService } from "../src/modules/shop-catalog/public-store.service.js"
import { ShopCatalogService } from "../src/modules/shop-catalog/shop-catalog.service.js"
import { NotificationWriter } from "../src/modules/shop-notifications/notification-writer.service.js"
import { CloudinaryConfigService } from "../src/modules/media/cloudinary-config.service.js"
import { fakeCloudinary, tempUrl } from "./media-test.js"
import { FakeDb } from "./shop-fake-db.js"
import { createShopApp } from "./shop-test-app.js"

// S-003 (đặc tả 1.75): người bán tự tạo cửa hàng, hồ sơ chủ (thuế + CCCD) và
// thông báo nhân viên có quyền duyệt.

type Row = Record<string, unknown>

const SELLER_A = 30n // chưa có hồ sơ chủ, chưa có cửa hàng
const SELLER_B = 31n // hồ sơ chủ đủ và đã có cửa hàng DaXacMinh: hồ sơ khóa
const SELLER_C = 32n // hồ sơ chủ trống, có cửa hàng ChuaNop
const BUYER = 7n
const CLOUD = "anha-test"
const CLOUD_SECRET = "test-only-cloudinary-secret"
const privateBase = `https://res.cloudinary.com/${CLOUD}/image/authenticated`
/** Chữ ký URL Cloudinary tính độc lập: base64url(SHA-1(public_id + secret)), 8 ký tự. */
const urlSignature = (publicId: string) =>
  "s--" +
  createHash("sha1")
    .update(publicId + CLOUD_SECRET)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .slice(0, 8) +
  "--"
const ID_B = "009876543210"
const TAX_B = "0101234567"

const user = (idNguoiDung: bigint, vaiTro: string, trangThai = "HoatDong") => ({
  idNguoiDung,
  vaiTro,
  trangThai,
  authVersion: 0,
})
const emptyOwner = (idNguoiBan: bigint) => ({
  idNguoiBan,
  soCCCD: null,
  matTruocCCCD: null,
  matSauCCCD: null,
  loaiThue: null,
  tenDoanhNghiep: null,
  maSoThue: null,
})
const store = (idCuaHang: bigint, idNguoiBan: bigint, extra: Row = {}) => ({
  idCuaHang,
  idNguoiBan,
  maShop: "CH" + idCuaHang,
  tenShop: "Shop " + idCuaHang,
  anh: null,
  moTa: null,
  tinh: "Thành phố Hà Nội",
  maTinh: "01",
  xa: "Phường Ba Đình",
  diaChiChiTiet: "Số 1",
  soDienThoai: "0900000000",
  trangThai: "HoatDong",
  trangThaiXacMinh: "DaXacMinh",
  lyDoTuChoi: null,
  ...extra,
})

function seed(): Record<string, Row[]> {
  return {
    nguoiDung: [
      user(SELLER_A, "NguoiBan"),
      user(SELLER_B, "NguoiBan"),
      user(SELLER_C, "NguoiBan"),
      user(BUYER, "NguoiMua"),
      user(1n, "NhanVien"),
      user(2n, "NhanVien"),
      user(5n, "NhanVien"),
      user(6n, "NhanVien", "BiKhoa"),
    ],
    nhanVienSan: [
      { idNhanVien: 1n, chucVu: "QuanTriVien" },
      { idNhanVien: 2n, chucVu: "KiemDuyetVien" },
      { idNhanVien: 5n, chucVu: "NhanVienVanHanh" },
      { idNhanVien: 6n, chucVu: "KiemDuyetVien" },
    ],
    nguoiBan: [
      emptyOwner(SELLER_A),
      {
        ...emptyOwner(SELLER_B),
        soCCCD: ID_B,
        matTruocCCCD: "/cccd/b-front.jpg",
        matSauCCCD: "/cccd/b-back.jpg",
        loaiThue: "HoKinhDoanh",
        tenDoanhNghiep: "Hộ Bình An",
        maSoThue: TAX_B,
      },
      emptyOwner(SELLER_C),
    ],
    cuaHang: [
      store(50n, SELLER_B),
      store(60n, SELLER_C, { trangThaiXacMinh: "ChuaNop" }),
    ],
  }
}

const owner = {
  taxType: "CaNhan",
  idNumber: "001234567890",
  idFrontUrl: "/cccd/a-front.jpg",
  idBackUrl: "https://cdn.example.test/cccd/a-back.jpg",
}
const storeInput = (name = "Nội thất An") => ({
  name,
  description: "Bàn ghế gỗ",
  phone: "0912345678",
  address: { provinceCode: "01", wardCode: "00004", detail: "Số 5 Kim Mã" },
})

describe("API đăng ký cửa hàng và hồ sơ chủ (S-003)", () => {
  let app: INestApplication
  let fake: FakeDb
  const tokens = new Map<bigint, string>()
  const cloud = fakeCloudinary()

  beforeAll(async () => {
    fake = new FakeDb()
    const created = await createShopApp(
      fake,
      [
        SellerStoresController,
        SellerOwnerProfileController,
        SellerStoreSubmissionController,
      ],
      [
        SellerStoresService,
        SellerStoreRegistrationService,
        CloudinaryConfigService,
        SellerStoreSubmissionService,
        NotificationWriter,
        PublicStoreService,
        // Tạm đóng/hủy đơn và thống kê catalog không thuộc phạm vi bộ thử này.
        { provide: StoreOrderClosureService, useValue: {} },
        { provide: ShopCatalogService, useValue: {} },
      ],
      {
        // Khóa giả chỉ dùng trong kiểm thử để ký URL ảnh CCCD riêng tư.
        CLOUDINARY_CLOUD_NAME: CLOUD,
        CLOUDINARY_API_KEY: "test-key",
        CLOUDINARY_API_SECRET: CLOUD_SECRET,
      },
      cloud.fetch
    )
    app = created.app
    for (const id of [SELLER_A, SELLER_B, SELLER_C])
      tokens.set(id, await created.token(id, "NguoiBan"))
    tokens.set(BUYER, await created.token(BUYER))
  })
  afterAll(async () => {
    await app?.close()
  })
  beforeEach(() => {
    fake.tables = seed()
    fake.hooks = {}
  })

  const http = () => request(app.getHttpServer())
  const create = (body: unknown, seller = SELLER_A) =>
    http()
      .post("/api/v1/seller/stores")
      .set("Authorization", tokens.get(seller)!)
      .send(body as object)
  const putOwner = (body: unknown, seller = SELLER_A) =>
    http()
      .put("/api/v1/seller/owner-profile")
      .set("Authorization", tokens.get(seller)!)
      .send(body as object)
  const getOwner = (seller = SELLER_A) =>
    http()
      .get("/api/v1/seller/owner-profile")
      .set("Authorization", tokens.get(seller)!)
  const storesOf = (seller: bigint) =>
    fake.table("cuaHang").filter((row) => row.idNguoiBan === seller)
  const ownerOf = (seller: bigint) =>
    fake.table("nguoiBan").find((row) => row.idNguoiBan === seller)!
  const notices = () => fake.table("thongBao")

  it("yêu cầu đăng nhập và vai trò người bán", async () => {
    await http().post("/api/v1/seller/stores").send({}).expect(401)
    await http().get("/api/v1/seller/owner-profile").expect(401)
    await create({ store: storeInput(), owner }, BUYER).expect(403)
    await http()
      .get("/api/v1/seller/owner-profile")
      .set("Authorization", tokens.get(BUYER)!)
      .expect(403)
    expect(fake.table("cuaHang")).toHaveLength(2)
  })

  it("tạo cửa hàng ChoDuyet, phân giải địa chỉ, lưu hồ sơ chủ và báo nhân viên duyệt", async () => {
    await create({ store: storeInput() })
      .expect(400)
      .expect(({ body }) =>
        expect(body.error.code).toBe("OWNER_PROFILE_REQUIRED")
      )
    expect(storesOf(SELLER_A)).toHaveLength(0)
    expect(notices()).toHaveLength(0)

    const response = await create({ store: storeInput(), owner }).expect(201)
    expect(SellerStoresGetStoreResponse.safeParse(response.body).success).toBe(
      true
    )
    expect(response.body).toMatchObject({
      name: "Nội thất An",
      status: "HoatDong",
      verificationStatus: "ChoDuyet",
      province: "Thành phố Hà Nội",
      ward: "Phường Ba Đình",
      address: "Số 5 Kim Mã",
      phone: "0912345678",
      description: "Bàn ghế gỗ",
      imageUrl: null,
      rejectionReason: null,
    })
    expect(response.body.code).toMatch(/^CH[0-9A-Z]+$/)
    const [row] = storesOf(SELLER_A)
    expect(row).toMatchObject({
      idCuaHang: BigInt(response.body.storeId),
      maTinh: "01",
      trangThaiXacMinh: "ChoDuyet",
    })
    expect(row!.thoiGianNop).toBeInstanceOf(Date)
    expect(row!.ngayMoCuaHang).toBeInstanceOf(Date)
    expect(ownerOf(SELLER_A)).toMatchObject({
      loaiThue: "CaNhan",
      soCCCD: "001234567890",
      matTruocCCCD: "/cccd/a-front.jpg",
      maSoThue: null,
    })

    // Chỉ nhân viên đang hoạt động có quyền stores.review nhận thông báo.
    expect(notices().map((item) => item.idNguoiDung)).toEqual([1n, 2n])
    expect(notices()[0]).toMatchObject({
      loai: "HeThong",
      tieuDe: "Hồ sơ cửa hàng mới chờ duyệt",
      loaiDoiTuong: "store",
      doiTuongLienQuan: response.body.storeId,
      idCuaHang: BigInt(response.body.storeId),
    })

    // Cửa hàng chờ duyệt chưa công khai (R-23).
    await expect(
      app.get(PublicStoreService).storeByCode(response.body.code)
    ).rejects.toMatchObject({ response: { code: "STORE_NOT_FOUND" } })

    // Lần sau dùng hồ sơ chủ đã lưu.
    await create({ store: storeInput("Nội thất An 2") }).expect(201)
    expect(storesOf(SELLER_A)).toHaveLength(2)
  })

  it("giới hạn 3 cửa hàng mỗi người bán, tính mọi trạng thái", async () => {
    fake
      .table("cuaHang")
      .push(
        store(70n, SELLER_A, { trangThaiXacMinh: "TuChoi", lyDoTuChoi: "Mờ" }),
        store(71n, SELLER_A, { trangThai: "BiKhoa" })
      )
    await create({ store: storeInput(), owner }).expect(201)
    await create({ store: storeInput("Thứ tư") })
      .expect(409)
      .expect(({ body }) => expect(body.error.code).toBe("STORE_LIMIT_REACHED"))
    expect(storesOf(SELLER_A)).toHaveLength(3)
    expect(notices()).toHaveLength(2)
  })

  it.each([
    [
      {
        ...storeInput(),
        address: { ...storeInput().address, wardCode: "99999" },
      },
      "INVALID_ADDRESS_LOCATION",
    ],
    [
      {
        ...storeInput(),
        address: { ...storeInput().address, provinceCode: "79" },
      },
      "INVALID_ADDRESS_LOCATION",
    ],
    [
      {
        ...storeInput(),
        address: { ...storeInput().address, provinceCode: "1" },
      },
      "VALIDATION_ERROR",
    ],
    [{ ...storeInput(), phone: "12345" }, "VALIDATION_ERROR"],
    [{ ...storeInput(), name: "   " }, "VALIDATION_ERROR"],
    [{ ...storeInput(), extra: true }, "VALIDATION_ERROR"],
  ])("từ chối dữ liệu cửa hàng sai %#", async (input, code) => {
    await create({ store: input, owner })
      .expect(400)
      .expect(({ body }) => expect(body.error.code).toBe(code))
    expect(storesOf(SELLER_A)).toHaveLength(0)
    expect(ownerOf(SELLER_A).soCCCD).toBeNull()
  })

  it.each([
    { ...owner, taxType: "DoanhNghiep", taxCode: "0101234568" },
    { ...owner, taxType: "HoKinhDoanh" },
    { ...owner, idNumber: "12345" },
    { ...owner, taxType: "CaNhan", taxCode: "123" },
    { ...owner, idFrontUrl: "//evil.example/x.jpg" },
    { ...owner, soCCCD: "001234567890" },
  ])("từ chối hồ sơ chủ sai %#", async (input) => {
    await create({ store: storeInput(), owner: input })
      .expect(400)
      .expect(({ body }) => expect(body.error.code).toBe("VALIDATION_ERROR"))
    await putOwner(input).expect(400)
    expect(storesOf(SELLER_A)).toHaveLength(0)
    expect(ownerOf(SELLER_A).soCCCD).toBeNull()
  })

  it("chấp nhận doanh nghiệp có tên và mã số thuế 13 số", async () => {
    await putOwner({
      ...owner,
      taxType: "DoanhNghiep",
      companyName: " Công ty An ",
      taxCode: "0101234568001",
    })
      .expect(200)
      .expect(({ body }) =>
        expect(body).toMatchObject({
          completed: true,
          taxType: "DoanhNghiep",
          companyName: "Công ty An",
          taxCode: "0101234568001",
        })
      )
  })

  it("trùng số CCCD hoặc mã số thuế của người bán khác trả 409, không lưu dở dang", async () => {
    await create({ store: storeInput(), owner: { ...owner, idNumber: ID_B } })
      .expect(409)
      .expect(({ body }) => expect(body.error.code).toBe("OWNER_ID_TAKEN"))
    await putOwner({ ...owner, taxType: "HoKinhDoanh", taxCode: TAX_B })
      .expect(409)
      .expect(({ body }) => expect(body.error.code).toBe("TAX_CODE_TAKEN"))
    expect(storesOf(SELLER_A)).toHaveLength(0)
    expect(ownerOf(SELLER_A).soCCCD).toBeNull()
    expect(ownerOf(SELLER_B).soCCCD).toBe(ID_B)
    expect(notices()).toHaveLength(0)
  })

  it("ánh xạ P2002 khi người bán khác ghi cùng số CCCD đồng thời", async () => {
    // Kiểm tra trước trong giao dịch chưa thấy trùng; bản ghi của người bán khác
    // chỉ xuất hiện sau khi giao dịch bị hủy (đã commit từ phiên khác).
    let raced = false
    fake.hooks["nguoiBan.update"] = () => {
      raced = true
      throw new Prisma.PrismaClientKnownRequestError("Unique constraint", {
        code: "P2002",
        clientVersion: "test",
      })
    }
    fake.hooks["nguoiBan.findFirst"] = (args) => {
      if (raced) ownerOf(SELLER_C).soCCCD = owner.idNumber
      return fake.delegate("nguoiBan", false).findFirst(args)
    }
    await create({ store: storeInput(), owner })
      .expect(409)
      .expect(({ body }) => expect(body.error.code).toBe("OWNER_ID_TAKEN"))
  })

  it("khóa hồ sơ chủ khi đã có cửa hàng DaXacMinh nhưng vẫn tạo cửa hàng bằng hồ sơ đã lưu", async () => {
    const changed = { ...owner, idNumber: "001234567891" }
    await create({ store: storeInput(), owner: changed }, SELLER_B)
      .expect(409)
      .expect(({ body }) =>
        expect(body.error.code).toBe("OWNER_PROFILE_LOCKED")
      )
    await putOwner(changed, SELLER_B)
      .expect(409)
      .expect(({ body }) =>
        expect(body.error.code).toBe("OWNER_PROFILE_LOCKED")
      )
    expect(ownerOf(SELLER_B).soCCCD).toBe(ID_B)
    expect(storesOf(SELLER_B)).toHaveLength(1)

    await create({ store: storeInput() }, SELLER_B).expect(201)
    expect(storesOf(SELLER_B)).toHaveLength(2)
  })

  it("hồ sơ chủ trả số CCCD đã che và chỉ của chính người bán", async () => {
    const empty = await getOwner().expect(200)
    expect(empty.body).toEqual({
      completed: false,
      locked: false,
      taxType: null,
      companyName: null,
      taxCode: null,
      idNumberMasked: null,
      idFrontUrl: null,
      idBackUrl: null,
    })
    const locked = await getOwner(SELLER_B).expect(200)
    expect(
      SellerOwnerProfileGetOwnerProfileResponse.safeParse(locked.body).success
    ).toBe(true)
    expect(locked.body).toMatchObject({
      completed: true,
      locked: true,
      taxCode: TAX_B,
      idNumberMasked: "********3210",
      idFrontUrl: "/cccd/b-front.jpg",
    })
    expect(JSON.stringify(locked.body)).not.toContain(ID_B)

    const saved = await putOwner(owner).expect(200)
    expect(saved.body).toMatchObject({
      completed: true,
      locked: false,
      idNumberMasked: "********7890",
      idBackUrl: owner.idBackUrl,
    })
    expect(JSON.stringify(saved.body)).not.toContain(owner.idNumber)
    expect(ownerOf(SELLER_B).soCCCD).toBe(ID_B)
  })

  it("ảnh CCCD Cloudinary riêng tư: lưu URL gốc, trả URL có chữ ký cho chính người bán", async () => {
    const front = "anha/identity/30/front.jpg"
    const back = "anha/identity/30/back.png"
    const signedFront = `${privateBase}/${urlSignature(front)}/v1700000000/${front}`
    const signedBack = `${privateBase}/${urlSignature(back)}/v1700000001/${back}`
    // Form điền sẵn gửi lại URL đã ký (hoặc chữ ký cũ): API bỏ chữ ký khi lưu.
    const saved = await putOwner({
      ...owner,
      idFrontUrl: signedFront,
      idBackUrl: `${privateBase}/s--AAAAAAAA--/v1700000001/${back}`,
    }).expect(200)
    expect(ownerOf(SELLER_A)).toMatchObject({
      matTruocCCCD: `${privateBase}/v1700000000/${front}`,
      matSauCCCD: `${privateBase}/v1700000001/${back}`,
    })
    expect(saved.body).toMatchObject({
      idFrontUrl: signedFront,
      idBackUrl: signedBack,
    })
    const read = await getOwner().expect(200)
    expect(read.body).toMatchObject({
      idFrontUrl: signedFront,
      idBackUrl: signedBack,
    })
    // URL không phải Cloudinary authenticated của cloud đã cấu hình giữ nguyên.
    const other = `https://res.cloudinary.com/other-cloud/image/authenticated/v1/${front}`
    const publicUrl = `https://res.cloudinary.com/${CLOUD}/image/upload/v1/${front}`
    await putOwner({ ...owner, idFrontUrl: other, idBackUrl: publicUrl })
      .expect(200)
      .expect(({ body }) =>
        expect(body).toMatchObject({ idFrontUrl: other, idBackUrl: publicUrl })
      )
  })

  it("chuyển ảnh cửa hàng và CCCD tải tạm vào thư mục cuối khi tạo cửa hàng", async () => {
    cloud.calls.length = 0
    const front = `${privateBase}/v1/anha/tam/30/identity/f1.jpg`
    const response = await create({
      store: { ...storeInput(), imageUrl: tempUrl(SELLER_A, "store-image/s1") },
      owner: { ...owner, idFrontUrl: front, idBackUrl: "/cccd/a-back.jpg" },
    }).expect(201)
    const [row] = storesOf(SELLER_A)
    const code = row!.maShop as string
    expect(response.body.code).toBe(code)
    expect(row!.anh).toMatch(
      new RegExp(
        `^https://res.cloudinary.com/${CLOUD}/image/upload/v2/anha/cua-hang/${code}/anh-cua-hang/anh-[a-z0-9]{6}\\.jpg$`
      )
    )
    expect(response.body.imageUrl).toBe(row!.anh)
    expect(ownerOf(SELLER_A).matTruocCCCD).toMatch(
      new RegExp(
        `^${privateBase}/v2/anha/nguoi-ban/30/cccd-mat-truoc-[a-z0-9]{6}\\.jpg$`
      )
    )
    // URL không phải ảnh tạm giữ nguyên, chỉ hai ảnh tạm được đổi tên.
    expect(ownerOf(SELLER_A).matSauCCCD).toBe("/cccd/a-back.jpg")
    expect(cloud.calls.map((call) => call.params.type)).toEqual([
      "upload",
      "authenticated",
    ])
  })

  it("tạo cửa hàng lỗi thì hoàn tác đổi tên ảnh tạm", async () => {
    cloud.calls.length = 0
    fake.tables.cuaHang!.push(
      store(61n, SELLER_A),
      store(62n, SELLER_A),
      store(63n, SELLER_A)
    )
    await create({
      store: { ...storeInput(), imageUrl: tempUrl(SELLER_A, "store-image/s2") },
      owner,
    }).expect(409)
    expect(cloud.calls).toHaveLength(2)
    expect(cloud.calls[1]!.params.to_public_id).toBe(
      "anha/tam/30/store-image/s2"
    )
  })

  it("gửi lại hồ sơ cần hồ sơ chủ và báo nhân viên duyệt", async () => {
    const submit = () =>
      http()
        .post("/api/v1/seller/stores/60/submission")
        .set("Authorization", tokens.get(SELLER_C)!)
    await submit()
      .expect(400)
      .expect(({ body }) =>
        expect(body.error.code).toBe("OWNER_PROFILE_REQUIRED")
      )
    expect(storesOf(SELLER_C)[0]!.trangThaiXacMinh).toBe("ChuaNop")

    await putOwner({ ...owner, idNumber: "001234567892" }, SELLER_C).expect(200)
    await submit().expect(200)
    expect(storesOf(SELLER_C)[0]!.trangThaiXacMinh).toBe("ChoDuyet")
    expect(notices()).toEqual([
      expect.objectContaining({
        idNguoiDung: 1n,
        tieuDe: "Hồ sơ cửa hàng gửi lại chờ duyệt",
        doiTuongLienQuan: "60",
      }),
      expect.objectContaining({ idNguoiDung: 2n, doiTuongLienQuan: "60" }),
    ])
  })

  it("hoàn tác cửa hàng và hồ sơ chủ khi ghi thông báo thất bại", async () => {
    fake.hooks["thongBao.create"] = () => {
      throw new Error("private SQL")
    }
    await create({ store: storeInput(), owner }).expect(500)
    expect(storesOf(SELLER_A)).toHaveLength(0)
    expect(ownerOf(SELLER_A).soCCCD).toBeNull()
  })
})
