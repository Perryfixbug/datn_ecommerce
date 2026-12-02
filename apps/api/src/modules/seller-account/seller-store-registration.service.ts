import { ConflictException, Injectable } from "@nestjs/common"
import { randomBytes } from "node:crypto"
import { Prisma } from "../../../generated/prisma/client.js"
import { displayCode } from "../../common/public-code.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { resolveLocation } from "../buyer-account/buyer-locations.js"
import { vietnamDate } from "../seller-analytics/analytics-period.js"
import { NotificationWriter } from "../shop-notifications/notification-writer.service.js"
import { CloudinaryConfigService } from "../media/cloudinary-config.service.js"
import { type MediaResolver, MediaService } from "../media/media.service.js"
import { mediaPaths } from "../../common/media-path.js"
import {
  type OwnerProfileInput,
  ownerMediaMoves,
  ownerProfileRequired,
  resolveOwnerMedia,
  ownerProfileView,
  readOwnerProfile,
  saveOwnerProfile,
  type StoreRegistrationInput,
  throwIfOwnerTaken,
} from "./owner-profile.js"
import { detail, detailSelect } from "./seller-stores.service.js"
import { notifyStoreReviewers } from "./store-review-notifier.js"

/** Số cửa hàng tối đa của một người bán, tính mọi trạng thái (S-003). */
const STORE_LIMIT = 3

function nextId() {
  return (randomBytes(8).readBigUInt64BE() & 0x3fffffffffffffffn) + 1n
}

function writeConflict(): never {
  throw new ConflictException({
    code: "STORE_WRITE_CONFLICT",
    message: "Dữ liệu vừa thay đổi. Vui lòng thử lại.",
  })
}

/**
 * S-003 (đặc tả 1.75): người bán tự đăng ký cửa hàng và gửi duyệt ngay; quản lý
 * hồ sơ chủ cửa hàng dùng chung cho mọi cửa hàng của người bán.
 */
@Injectable()
export class SellerStoreRegistrationService {
  constructor(
    private readonly db: PrismaService,
    private readonly writer: NotificationWriter,
    private readonly cloudinary: CloudinaryConfigService,
    private readonly media: MediaService
  ) {}

  /**
   * Mã gian hàng sinh trước giao dịch để chuyển ảnh tạm vào
   * anha/cua-hang/<mã>/anh-cua-hang và CCCD vào anha/nguoi-ban/<id> trước khi ghi.
   */
  async create(seller: bigint, input: StoreRegistrationInput) {
    const { store } = input
    const location = resolveLocation(
      store.address.provinceCode,
      store.address.wardCode
    )
    const code = displayCode("CH", new Date())
    const moves = [
      { url: store.imageUrl, to: `${mediaPaths.storeImage(code)}/anh` },
      ...ownerMediaMoves(seller, input.owner),
    ]
    return this.media.commit(seller, moves, (resolve) => {
      const owner = resolveOwnerMedia(input.owner, resolve)
      return this.register(seller, store, owner, code, location, resolve)
    })
  }

  private register(
    seller: bigint,
    store: StoreRegistrationInput["store"],
    owner: OwnerProfileInput | undefined,
    code: string,
    location: ReturnType<typeof resolveLocation>,
    resolve: MediaResolver
  ) {
    return this.serializable(seller, owner, async (tx) => {
      const state = await readOwnerProfile(tx, seller)
      if (
        (await tx.cuaHang.count({ where: { idNguoiBan: seller } })) >=
        STORE_LIMIT
      )
        throw new ConflictException({
          code: "STORE_LIMIT_REACHED",
          message: `Mỗi người bán chỉ được tạo tối đa ${STORE_LIMIT} cửa hàng`,
        })
      const now = new Date()
      if (owner) await saveOwnerProfile(tx, seller, owner, state, now)
      else if (!state.completed) ownerProfileRequired()

      const id = nextId()
      const name = store.name.trim()
      const row = await tx.cuaHang.create({
        data: {
          idCuaHang: id,
          idNguoiBan: seller,
          maShop: code,
          tenShop: name,
          moTa: store.description?.trim() || null,
          anh: resolve(store.imageUrl) ?? null,
          soDienThoai: store.phone,
          tinh: location.tinh,
          maTinh: store.address.provinceCode,
          xa: location.xa,
          diaChiChiTiet: store.address.detail.trim(),
          ngayMoCuaHang: new Date(vietnamDate(now)),
          trangThai: "HoatDong",
          trangThaiXacMinh: "ChoDuyet",
          lyDoTuChoi: null,
          thoiGianNop: now,
          giaoDien: {},
          danhMucHienThi: [],
          createdAt: now,
          updatedAt: now,
        },
        select: detailSelect,
      })
      await notifyStoreReviewers(tx, this.writer, { id, name }, "new", now)
      return detail(row)
    })
  }

  async getOwnerProfile(seller: bigint) {
    return ownerProfileView(
      await readOwnerProfile(this.db, seller),
      this.cloudinary.get()
    )
  }

  async updateOwnerProfile(seller: bigint, raw: OwnerProfileInput) {
    return this.media.commit(
      seller,
      ownerMediaMoves(seller, raw),
      (resolve) => {
        const input = resolveOwnerMedia(raw, resolve)!
        return this.serializable(seller, input, async (tx) => {
          const state = await readOwnerProfile(tx, seller)
          return ownerProfileView(
            await saveOwnerProfile(tx, seller, input, state, new Date()),
            this.cloudinary.get()
          )
        })
      }
    )
  }

  private async serializable<T>(
    seller: bigint,
    owner: OwnerProfileInput | undefined,
    work: (tx: Prisma.TransactionClient) => Promise<T>
  ) {
    try {
      return await this.db.$transaction(work, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2002") {
          await throwIfOwnerTaken(this.db, seller, owner)
          writeConflict()
        }
        if (error.code === "P2034") writeConflict()
      }
      throw error
    }
  }
}
