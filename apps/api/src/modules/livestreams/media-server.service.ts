import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common"
import { ConfigService } from "@nestjs/config"

// Bọc API điều khiển của MediaMTX (R-26). Video không đi qua API: người bán phát thẳng
// vào MediaMTX (RTMP/WHIP), người xem đọc WHEP. API chỉ hỏi trạng thái luồng, số người
// xem và ngắt người phát. Cấu hình:
// - MEDIA_API_URL: API điều khiển nội bộ (http://mediamtx:9997), không mở ra Internet.
// - MEDIA_RTMP_URL: địa chỉ RTMP công khai cho OBS (rtmp://live.example.com:1935).
// - MEDIA_WEBRTC_URL: địa chỉ WHIP/WHEP công khai (https://live.example.com).
// - MEDIA_SECRET: secret của hook xác thực và mật khẩu tài khoản chuyển mã nội bộ.

/** Tên luồng trong MediaMTX theo phiên: gốc của người bán và hai luồng cho người xem. */
export const livePath = (id: bigint) => `live${id}`
export const PUBLISH_USER = "anha"
export const TRANSCODER_USER = "transcoder"

export type MediaStreamState = {
  live: boolean
  /** Chiều cao video luồng gốc; null khi chưa biết. */
  height: number | null
  viewerCount: number
}

type PathInfo = {
  online?: boolean
  ready?: boolean
  source?: { type?: string; id?: string } | null
  readerCount?: number
  readers?: unknown[]
  tracks2?: { codec?: string; codecProps?: { height?: number } | null }[]
}

/** Loại nguồn phát → endpoint ngắt kết nối của API MediaMTX. */
const KICK_ROUTES: Record<string, string> = {
  rtmpConn: "rtmpconns",
  rtmpsConn: "rtmpsconns",
  webRTCSession: "webrtcsessions",
  rtspSession: "rtspsessions",
  rtspsSession: "rtspssessions",
  srtConn: "srtconns",
}

export type MediaFetch = (url: string, init?: RequestInit) => Promise<Response>
export const MEDIA_FETCH = Symbol("MEDIA_FETCH")

function unavailable(): never {
  throw new ServiceUnavailableException({
    code: "LIVESTREAM_UNAVAILABLE",
    message: "Dịch vụ livestream tạm thời không khả dụng",
  })
}

const trimSlash = (value: string) => value.replace(/\/+$/, "")

@Injectable()
export class MediaServerService {
  private readonly logger = new Logger(MediaServerService.name)

  constructor(
    private readonly config: ConfigService,
    @Inject(MEDIA_FETCH) private readonly fetcher: MediaFetch
  ) {}

  private value(name: string) {
    return this.config.get<string>(name)?.trim() || undefined
  }

  /** Đủ cấu hình API nội bộ, địa chỉ công khai và secret; thiếu thì mọi thao tác trả 503. */
  configured() {
    return Boolean(
      this.value("MEDIA_API_URL") &&
      this.value("MEDIA_RTMP_URL") &&
      this.value("MEDIA_WEBRTC_URL") &&
      this.value("MEDIA_SECRET")
    )
  }

  /** Tạo phiên khi máy chủ media chưa cấu hình thì báo 503 ngay. */
  ensureConfigured() {
    if (!this.configured()) unavailable()
  }

  private require(name: string) {
    const value = this.value(name)
    if (!value || !this.configured()) unavailable()
    return trimSlash(value)
  }

  /** So khớp secret của hook; thiếu cấu hình thì luôn từ chối. */
  secretMatches(secret: string | undefined) {
    const expected = this.value("MEDIA_SECRET")
    return Boolean(expected && secret && secret === expected)
  }

  /** Thông tin phát cho OBS (RTMP) và camera trình duyệt (WHIP). */
  ingest(id: bigint, key: string) {
    const path = livePath(id)
    const query = new URLSearchParams({ user: PUBLISH_USER, pass: key })
    return {
      rtmpUrl: `${this.require("MEDIA_RTMP_URL")}/`,
      streamKey: `${path}?${query.toString()}`,
      whipUrl: `${this.require("MEDIA_WEBRTC_URL")}/${path}/whip`,
      publishUser: PUBLISH_USER,
      publishPassword: key,
    }
  }

  /** URL WHEP 720p/480p cho người xem; null khi chưa cấu hình (không chặn trang xem). */
  playback(id: bigint) {
    const base = this.value("MEDIA_WEBRTC_URL")
    if (!base) return null
    const path = livePath(id)
    return {
      hdUrl: `${trimSlash(base)}/${path}_hd/whep`,
      sdUrl: `${trimSlash(base)}/${path}_sd/whep`,
    }
  }

  private async request(route: string, init?: RequestInit) {
    const base = this.require("MEDIA_API_URL")
    try {
      return await this.fetcher(`${base}${route}`, {
        ...init,
        signal: AbortSignal.timeout(3000),
      })
    } catch (error) {
      this.logger.warn(
        `MediaMTX ${route} lỗi: ${error instanceof Error ? error.name : "unknown"}`
      )
      unavailable()
    }
  }

  /** Thông tin một luồng; 404 (chưa có ai phát) trả null. */
  private async path(name: string): Promise<PathInfo | null> {
    const response = await this.request(
      `/v3/paths/get/${encodeURIComponent(name)}`
    )
    if (response.status === 404) return null
    if (!response.ok) {
      this.logger.warn(`MediaMTX paths/get trả ${response.status}`)
      unavailable()
    }
    return (await response.json()) as PathInfo
  }

  private static readers(info: PathInfo | null) {
    if (!info) return 0
    return info.readerCount ?? info.readers?.length ?? 0
  }

  /** Trạng thái luồng gốc và số người xem trên hai luồng 720p/480p. */
  async state(id: bigint): Promise<MediaStreamState> {
    const path = livePath(id)
    const source = await this.path(path)
    const live = Boolean(source && (source.online ?? source.ready))
    if (!live) return { live: false, height: null, viewerCount: 0 }
    const video = source?.tracks2?.find((track) => track.codecProps?.height)
    const [hd, sd] = await Promise.all([
      this.path(`${path}_hd`),
      this.path(`${path}_sd`),
    ])
    return {
      live,
      height: video?.codecProps?.height ?? null,
      viewerCount:
        MediaServerService.readers(hd) + MediaServerService.readers(sd),
    }
  }

  /** Ngắt người đang phát vào luồng gốc; không có ai phát thì bỏ qua. */
  async kick(id: bigint) {
    const source = (await this.path(livePath(id)))?.source
    const route = source?.type ? KICK_ROUTES[source.type] : undefined
    if (!source?.id || !route) return
    const response = await this.request(
      `/v3/${route}/kick/${encodeURIComponent(source.id)}`,
      { method: "POST" }
    )
    if (!response.ok && response.status !== 404) {
      this.logger.warn(`MediaMTX kick trả ${response.status}`)
      unavailable()
    }
  }
}
