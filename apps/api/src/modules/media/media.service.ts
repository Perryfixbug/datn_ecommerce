import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from "@nestjs/common"
import {
  type CloudinaryConfig,
  exceedsUploadLimit,
  MAX_UPLOAD_BYTES,
  parseCloudinaryAsset,
  signUploadParams,
  verifyNotificationSignature,
} from "../../common/cloudinary-url.js"
import { mediaPaths, withSuffix } from "../../common/media-path.js"
import { CloudinaryConfigService } from "./cloudinary-config.service.js"

/** Hàm fetch tối thiểu dùng gọi Cloudinary; tiêm được để kiểm thử không ra mạng. */
export type CloudinaryFetch = (
  url: string,
  init: { method: "POST"; headers: Record<string, string>; body: string }
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>

export const CLOUDINARY_FETCH = Symbol("CLOUDINARY_FETCH")

/** Một URL cần chuyển khỏi thư mục tạm: `to` là public_id đích chưa có đuôi ngẫu nhiên. */
export type MediaMove = { url: string | null | undefined; to: string }

/** Thay URL tạm đã chuyển bằng URL mới; URL khác trả nguyên văn. */
export type MediaResolver = <U extends string | null | undefined>(url: U) => U

type Moved = {
  from: string
  to: string
  resourceType: string
  type: string
}

/** Tài nguyên Cloudinary cần xóa: public_id không đuôi, resource_type và type. */
type Asset = { publicId: string; resourceType: string; type: string }

function fileTooLarge(resourceType: string): never {
  const limit = resourceType === "video" ? "50 MB" : "5 MB"
  throw new BadRequestException({
    code: "FILE_TOO_LARGE",
    message: `Tệp vượt dung lượng cho phép (${resourceType === "video" ? "video" : "ảnh"} tối đa ${limit})`,
  })
}

/**
 * Chuyển ảnh/video tải tạm (anha/tam/<userId>/…) vào thư mục cuối theo mã nghiệp
 * vụ bằng Cloudinary rename khi bản ghi được lưu.
 *
 * Thứ tự an toàn: gọi Cloudinary TRƯỚC giao dịch DB (không giữ giao dịch mở khi
 * gọi mạng), ghi DB với URL mới; nếu ghi DB lỗi thì đổi tên ngược lại (best
 * effort) để URL tạm client đang giữ vẫn dùng được khi gửi lại. Lỗi Cloudinary
 * không làm hỏng thao tác lưu: giữ URL tạm và ghi cảnh báo.
 */
@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name)

  constructor(
    private readonly cloudinary: CloudinaryConfigService,
    @Inject(CLOUDINARY_FETCH) private readonly fetcher: CloudinaryFetch
  ) {}

  /**
   * Đổi tên các URL tạm của chính người dùng; trả resolver URL cũ → mới và hàm
   * hoàn tác. URL của cloud khác, ngoài thư mục tạm của người dùng hoặc khi chưa
   * cấu hình Cloudinary đi qua nguyên văn.
   */
  async finalizeMedia(userId: string, moves: MediaMove[]) {
    const config = this.cloudinary.get()
    const urls = new Map<string, string>()
    const done: Moved[] = []
    const prefix = mediaPaths.temp(userId) + "/"
    for (const move of moves) {
      if (!config || !move.url || urls.has(move.url)) continue
      const asset = parseCloudinaryAsset(move.url, config.cloudName)
      if (!asset || !asset.publicId.startsWith(prefix)) continue
      const to = withSuffix(move.to)
      const next = await this.rename(config, {
        from: asset.publicId,
        to,
        resourceType: asset.resourceType,
        type: asset.type,
      })
      if (!next) continue
      // Rename trả dung lượng thật: tệp vượt giới hạn bị xóa, hoàn tác các tệp
      // đã chuyển trước đó rồi báo 400 để không lưu bản ghi trỏ tới tệp quá cỡ.
      if (exceedsUploadLimit(asset.resourceType, next.bytes)) {
        await this.destroy(config, {
          publicId: to,
          resourceType: asset.resourceType,
          type: asset.type,
        })
        for (const item of done)
          await this.rename(config, { ...item, from: item.to, to: item.from })
        fileTooLarge(asset.resourceType)
      }
      urls.set(move.url, next.url)
      done.push({
        from: asset.publicId,
        to,
        resourceType: asset.resourceType,
        type: asset.type,
      })
    }
    const resolve = ((url: string | null | undefined) =>
      url ? (urls.get(url) ?? url) : url) as MediaResolver
    const revert = async () => {
      if (!config) return
      for (const item of done)
        await this.rename(config, { ...item, from: item.to, to: item.from })
    }
    return { resolve, revert }
  }

  /** Chuyển ảnh tạm rồi ghi; ghi lỗi thì hoàn tác đổi tên và ném lại lỗi gốc. */
  async commit<T>(
    userId: string | bigint,
    moves: MediaMove[],
    write: (resolve: MediaResolver) => Promise<T>
  ): Promise<T> {
    const { resolve, revert } = await this.finalizeMedia(String(userId), moves)
    try {
      return await write(resolve)
    } catch (error) {
      await revert()
      throw error
    }
  }

  /**
   * Thông báo Cloudinary gửi tới notification_url đã ký trong quyền tải lên:
   * chữ ký sai/thiếu hoặc chưa cấu hình trả 401; tệp tải lên trong thư mục anha/
   * vượt MAX_UPLOAD_BYTES bị xóa. Trả true khi đã xóa.
   */
  async handleUploadNotification(
    rawBody: string,
    timestamp: string | undefined,
    signature: string | undefined,
    now = new Date()
  ) {
    const config = this.cloudinary.get()
    if (
      !config ||
      !verifyNotificationSignature(
        rawBody,
        timestamp,
        signature,
        config.apiSecret,
        Math.floor(now.getTime() / 1000)
      )
    )
      throw new UnauthorizedException({
        code: "INVALID_SIGNATURE",
        message: "Chữ ký thông báo Cloudinary không hợp lệ",
      })
    let body: unknown
    try {
      body = JSON.parse(rawBody)
    } catch {
      return false
    }
    if (typeof body !== "object" || body === null) return false
    const {
      notification_type: kind,
      public_id: publicId,
      resource_type: resourceType,
      type,
      bytes,
    } = body as Record<string, unknown>
    if (
      kind !== "upload" ||
      typeof publicId !== "string" ||
      !publicId.startsWith("anha/") ||
      typeof resourceType !== "string" ||
      !exceedsUploadLimit(resourceType, bytes)
    )
      return false
    const limit =
      MAX_UPLOAD_BYTES[resourceType as keyof typeof MAX_UPLOAD_BYTES]
    this.logger.warn(
      `Xóa tệp tải lên vượt giới hạn ${publicId} (${String(bytes)} > ${limit} byte)`
    )
    await this.destroy(config, {
      publicId,
      resourceType,
      type: typeof type === "string" ? type : "upload",
    })
    return true
  }

  /** POST /<resource_type>/destroy có chữ ký, xóa cả bản cache CDN; lỗi chỉ ghi cảnh báo. */
  private async destroy(config: CloudinaryConfig, asset: Asset) {
    const params = {
      invalidate: "true",
      public_id: asset.publicId,
      timestamp: Math.floor(Date.now() / 1000),
      type: asset.type,
    }
    try {
      const response = await this.fetcher(
        `https://api.cloudinary.com/v1_1/${config.cloudName}/${asset.resourceType}/destroy`,
        {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: this.signedBody(config, params),
        }
      )
      if (!response.ok)
        this.logger.warn(
          `Cloudinary destroy ${asset.publicId} thất bại (HTTP ${response.status})`
        )
    } catch (error) {
      this.logger.warn(
        `Cloudinary destroy ${asset.publicId} lỗi mạng: ${error instanceof Error ? error.message : "không rõ"}`
      )
    }
  }

  private signedBody(
    config: CloudinaryConfig,
    params: Record<string, string | number>
  ) {
    return new URLSearchParams({
      ...Object.fromEntries(
        Object.entries(params).map(([key, value]) => [key, String(value)])
      ),
      api_key: config.apiKey,
      signature: signUploadParams(params, config.apiSecret),
    }).toString()
  }

  /**
   * POST /<resource_type>/rename có chữ ký; trả secure_url mới kèm bytes (dung
   * lượng thật Cloudinary báo, nếu có) hoặc null khi lỗi.
   */
  private async rename(config: CloudinaryConfig, item: Moved) {
    const params = {
      from_public_id: item.from,
      to_public_id: item.to,
      overwrite: "false",
      timestamp: Math.floor(Date.now() / 1000),
      type: item.type,
    }
    try {
      const response = await this.fetcher(
        `https://api.cloudinary.com/v1_1/${config.cloudName}/${item.resourceType}/rename`,
        {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: this.signedBody(config, params),
        }
      )
      const json = (await response.json().catch(() => null)) as {
        secure_url?: unknown
        bytes?: unknown
      } | null
      if (response.ok && typeof json?.secure_url === "string")
        return { url: json.secure_url, bytes: json.bytes }
      this.logger.warn(
        `Cloudinary rename ${item.from} -> ${item.to} thất bại (HTTP ${response.status})`
      )
    } catch (error) {
      this.logger.warn(
        `Cloudinary rename ${item.from} -> ${item.to} lỗi mạng: ${error instanceof Error ? error.message : "không rõ"}`
      )
    }
    return null
  }
}
