import { Inject, Injectable, Logger } from "@nestjs/common"
import {
  type CloudinaryConfig,
  parseCloudinaryAsset,
  signUploadParams,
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
      urls.set(move.url, next)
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

  /** POST /<resource_type>/rename có chữ ký; trả secure_url mới hoặc null khi lỗi. */
  private async rename(config: CloudinaryConfig, item: Moved) {
    const params = {
      from_public_id: item.from,
      to_public_id: item.to,
      overwrite: "false",
      timestamp: Math.floor(Date.now() / 1000),
      type: item.type,
    }
    const body = new URLSearchParams({
      ...Object.fromEntries(
        Object.entries(params).map(([key, value]) => [key, String(value)])
      ),
      api_key: config.apiKey,
      signature: signUploadParams(params, config.apiSecret),
    })
    try {
      const response = await this.fetcher(
        `https://api.cloudinary.com/v1_1/${config.cloudName}/${item.resourceType}/rename`,
        {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: body.toString(),
        }
      )
      const json = (await response.json().catch(() => null)) as {
        secure_url?: unknown
      } | null
      if (response.ok && typeof json?.secure_url === "string")
        return json.secure_url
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
