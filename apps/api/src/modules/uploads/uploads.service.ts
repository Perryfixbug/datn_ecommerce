import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common"
import type { z } from "zod"
import type { ShopUploadsCreateUploadSignatureBody } from "../../../../../packages/api-contract/src/generated/shop.js"
import type { UploadsCreateUploadSignatureBody } from "../../../../../packages/api-contract/src/generated/admin.js"
import {
  buyerMediaToken,
  labelled,
  mediaPaths,
  mediaSuffix,
  withSuffix,
} from "../../common/media-path.js"
import {
  normalizeCode,
  ORDERLESS_COMPLAINT_BASE,
  parseCaseCode,
} from "../../common/public-code.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import type { AuthUser } from "../auth/auth.types.js"
import { CloudinaryConfigService } from "../media/cloudinary-config.service.js"
import {
  buildUploadSignature,
  canUseShopPurpose,
  type ShopUploadPurpose,
} from "./upload-signature.js"

export type ShopUploadRequest = z.infer<
  typeof ShopUploadsCreateUploadSignatureBody
>
export type AdminUploadRequest = z.infer<
  typeof UploadsCreateUploadSignatureBody
>

type ContextField =
  | "storeCode"
  | "productCode"
  | "caseCode"
  | "orderCode"
  | "videoId"

/** Trường ngữ cảnh mà từng purpose nhận; trường khác trả 400. */
const contextFields: Record<ShopUploadPurpose, readonly ContextField[]> = {
  "store-image": ["storeCode"],
  "store-banner": ["storeCode"],
  "product-image": ["productCode", "storeCode"],
  "variant-image": ["productCode", "storeCode"],
  video: ["videoId", "storeCode"],
  "video-cover": ["videoId", "storeCode"],
  identity: [],
  evidence: ["caseCode"],
  "review-image": ["orderCode"],
  avatar: [],
}

function notFound(): never {
  throw new NotFoundException({
    code: "NOT_FOUND",
    message: "Không tìm thấy dữ liệu của ngữ cảnh tải lên",
  })
}

/**
 * Cấp chữ ký tải trực tiếp lên Cloudinary; API không nhận file. Có ngữ cảnh
 * (mã nghiệp vụ thuộc người gọi) thì public_id trỏ thẳng thư mục cuối, không có
 * thì vào thư mục tạm anha/tam/<userId>/<purpose>/ và được chuyển khi lưu.
 */
@Injectable()
export class UploadsService {
  constructor(
    private readonly cloudinary: CloudinaryConfigService,
    private readonly db: PrismaService
  ) {}

  /** Người mua/người bán: purpose phải thuộc vai trò, nếu không trả 403. */
  async signForShop(user: AuthUser, input: ShopUploadRequest) {
    const { purpose } = input
    if (!canUseShopPurpose(user.role, purpose))
      throw new ForbiddenException({
        code: "FORBIDDEN",
        message: "Vai trò hiện tại không được tải lên cho mục đích này",
      })
    const allowed = contextFields[purpose]
    const extra = (
      ["storeCode", "productCode", "caseCode", "orderCode", "videoId"] as const
    ).filter((field) => input[field] !== undefined && !allowed.includes(field))
    if (extra.length)
      throw new BadRequestException({
        code: "UPLOAD_CONTEXT_MISMATCH",
        message: `Mục đích ${purpose} không nhận ${extra.join(", ")}`,
      })
    const config = this.requireConfig()
    const publicId = await this.shopPublicId(user, input, config.apiSecret)
    return buildUploadSignature(config, purpose, publicId, new Date())
  }

  /** Nhân viên đã qua kiểm tra quyền sửa trang chủ. */
  signForAdmin(_user: AuthUser, input: AdminUploadRequest) {
    const config = this.requireConfig()
    const publicId = `${mediaPaths.homepage()}/${withSuffix(labelled("banner", input.name))}`
    return buildUploadSignature(config, input.purpose, publicId, new Date())
  }

  private requireConfig() {
    const config = this.cloudinary.get()
    if (!config)
      throw new ServiceUnavailableException({
        code: "UPLOAD_UNAVAILABLE",
        message: "Máy chủ chưa cấu hình tải ảnh/video",
      })
    return config
  }

  private async shopPublicId(
    user: AuthUser,
    input: ShopUploadRequest,
    secret: string
  ) {
    const { purpose, name } = input
    const userId = BigInt(user.id)
    const seller = user.role === "NguoiBan"
    // Ảnh đại diện vào thẳng thư mục ổn định của người mua, không lộ ID số.
    if (purpose === "avatar")
      return `${mediaPaths.buyerAvatar(buyerMediaToken(secret, user.id))}/${withSuffix("avatar")}`
    if (purpose === "identity")
      return `${mediaPaths.identity(user.id)}/${withSuffix(labelled("cccd", name))}`
    if (
      (purpose === "store-image" || purpose === "store-banner") &&
      input.storeCode
    ) {
      const store = await this.db.cuaHang.findFirst({
        where: { maShop: normalizeCode(input.storeCode), idNguoiBan: userId },
        select: { maShop: true },
      })
      if (!store?.maShop) notFound()
      return purpose === "store-image"
        ? `${mediaPaths.storeImage(store.maShop)}/${withSuffix(labelled("anh", name))}`
        : `${mediaPaths.storeBanner(store.maShop)}/${withSuffix(labelled("banner", name))}`
    }
    if (
      (purpose === "product-image" || purpose === "variant-image") &&
      input.productCode
    ) {
      const product = await this.db.sanPham.findFirst({
        where: {
          maSanPham: normalizeCode(input.productCode),
          deletedAt: null,
          cuaHang: { idNguoiBan: userId },
        },
        select: { maSanPham: true, cuaHang: { select: { maShop: true } } },
      })
      const storeCode = this.matchStore(product?.cuaHang.maShop, input)
      if (!product?.maSanPham) notFound()
      const base = mediaPaths.product(storeCode, product.maSanPham)
      return purpose === "product-image"
        ? `${base}/${withSuffix(labelled("anh", name))}`
        : `${base}/${withSuffix(labelled("bien-the", name))}`
    }
    if ((purpose === "video" || purpose === "video-cover") && input.videoId) {
      const video = await this.db.videoNgan.findFirst({
        where: {
          idVideo: BigInt(input.videoId),
          cuaHang: { idNguoiBan: userId },
        },
        select: { idVideo: true, cuaHang: { select: { maShop: true } } },
      })
      const storeCode = this.matchStore(video?.cuaHang.maShop, input)
      const base = mediaPaths.video(storeCode, video!.idVideo.toString())
      return `${base}/${withSuffix(purpose === "video" ? "video" : "anh-bia")}`
    }
    if (purpose === "evidence" && input.caseCode) {
      const code = await this.ownedCase(userId, seller, input.caseCode)
      return `${mediaPaths.caseFile(code)}/${withSuffix(labelled("bang-chung", name))}`
    }
    if (purpose === "review-image" && input.orderCode) {
      const order = await this.db.donHangRieng.findFirst({
        where: {
          maDonHangRieng: normalizeCode(input.orderCode),
          donHang: { idNguoiMua: userId },
        },
        select: { maDonHangRieng: true },
      })
      if (!order?.maDonHangRieng) notFound()
      return `${mediaPaths.review(order.maDonHangRieng)}/${withSuffix(labelled("anh", name))}`
    }
    return `${mediaPaths.temp(user.id)}/${purpose}/${mediaSuffix()}`
  }

  /** Mã gian hàng của bản ghi; storeCode gửi kèm phải khớp, nếu không trả 404. */
  private matchStore(
    code: string | null | undefined,
    input: ShopUploadRequest
  ) {
    if (
      !code ||
      (input.storeCode !== undefined && normalizeCode(input.storeCode) !== code)
    )
      notFound()
    return code
  }

  /**
   * Mã hồ sơ thuộc người gọi: người mua là chủ báo cáo/khiếu nại hoặc đơn của
   * phiếu hoàn/tranh chấp; người bán chỉ là gian hàng của phiếu hoàn/tranh chấp.
   */
  private async ownedCase(userId: bigint, seller: boolean, raw: string) {
    const parsed = parseCaseCode(raw) ?? notFound()
    const party = seller
      ? { donHangRieng: { cuaHang: { idNguoiBan: userId } } }
      : { donHangRieng: { donHang: { idNguoiMua: userId } } }
    if (parsed.kind === "record") {
      const [ret, dispute, report] = await Promise.all([
        this.db.hoanHang.findFirst({
          where: { maHoanHang: parsed.code, ...party },
          select: { maHoanHang: true },
        }),
        this.db.tranhChap.findFirst({
          where: { maTranhChap: parsed.code, hoanHang: party },
          select: { maTranhChap: true },
        }),
        seller
          ? null
          : this.db.baoCao.findFirst({
              where: { maBaoCao: parsed.code, idNguoiMua: userId },
              select: { maBaoCao: true },
            }),
      ])
      return (
        ret?.maHoanHang ??
        dispute?.maTranhChap ??
        report?.maBaoCao ??
        notFound()
      )
    }
    if (seller) notFound()
    let group: { idDonHang: bigint | null; idCuaHang: bigint | null } | null =
      null
    if (parsed.base === ORDERLESS_COMPLAINT_BASE)
      group = { idDonHang: null, idCuaHang: null }
    else {
      const own = { idNguoiMua: userId }
      const [shopOrder, order] = await Promise.all([
        this.db.donHangRieng.findFirst({
          where: { maDonHangRieng: parsed.base, donHang: own },
          select: { idDonHang: true, idCuaHang: true },
        }),
        this.db.donHang.findFirst({
          where: { maDonHang: parsed.base, ...own },
          select: { idDonHang: true },
        }),
      ])
      group = shopOrder ?? (order ? { ...order, idCuaHang: null } : null)
    }
    if (!group) notFound()
    const count = await this.db.khieuNai.count({
      where: { idNguoiGui: userId, ...group },
    })
    if (count < parsed.position) notFound()
    return `${parsed.base}-${parsed.position}`
  }
}
