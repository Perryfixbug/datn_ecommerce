import { createHash } from "node:crypto"
import { gunzipSync } from "node:zlib"
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3"
import { Inject, Injectable, Logger, Optional } from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import type { ModelCandidates } from "./recommendation-scoring.js"

/** Chu kỳ kiểm tra latest.json; pipeline train chạy theo ngày nên vài phút là đủ. */
const REFRESH_MS = 10 * 60_000

/** Con trỏ do pipeline ml/ ghi ở <output_uri>/latest.json sau mỗi run đạt ngưỡng. */
type LatestPointer = {
  schema_version: number
  run_id: string
  candidates_key: string
  size: number
  sha256: string
}

type CandidatesFile = {
  schema_version: number
  score_range: [number, number]
  users: Record<string, [string, number][]>
  products: Record<string, [string, number][]>
  /** Danh sách phổ biến chung; file của run cũ có thể chưa có. */
  popular?: [string, number][]
}

/** Đọc toàn bộ object S3 vào bộ nhớ; test thay bằng bản giả qua token này. */
export type ObjectReader = (bucket: string, key: string) => Promise<Buffer>
const RECOMMENDATION_OBJECT_READER = Symbol("RECOMMENDATION_OBJECT_READER")

function s3Reader(region: string | undefined): ObjectReader {
  const client = new S3Client({ region })
  return async (bucket, key) => {
    const response = await client.send(
      new GetObjectCommand({ Bucket: bucket, Key: key })
    )
    if (!response.Body) throw new Error("S3 object rỗng")
    return Buffer.from(await response.Body.transformToByteArray())
  }
}

function parseS3Uri(value: string) {
  const url = new URL(value)
  if (url.protocol !== "s3:" || !url.hostname)
    throw new Error("RECOMMENDATION_S3_URI phải có dạng s3://bucket/prefix")
  return {
    bucket: url.hostname,
    prefix: url.pathname.replace(/^\/+|\/+$/g, ""),
  }
}

/** Danh sách [id, điểm] → Map; bỏ ID không phải số và điểm ngoài [0, 1]. */
function toScores(rows: unknown): Map<bigint, number> {
  const scores = new Map<bigint, number>()
  if (!Array.isArray(rows)) return scores
  for (const row of rows) {
    if (!Array.isArray(row)) continue
    const [id, score] = row as [unknown, unknown]
    if (
      typeof id !== "string" ||
      !/^\d+$/.test(id) ||
      typeof score !== "number" ||
      !(score >= 0 && score <= 1)
    )
      continue
    scores.set(BigInt(id), score)
  }
  return scores
}

function toLists(record: unknown) {
  const lists = new Map<bigint, Map<bigint, number>>()
  if (typeof record !== "object" || record === null) return lists
  for (const [id, rows] of Object.entries(record)) {
    if (!/^\d+$/.test(id)) continue
    const scores = toScores(rows)
    if (scores.size) lists.set(BigInt(id), scores)
  }
  return lists
}

/**
 * Nạp định kỳ ứng viên và điểm (0–1) do SageMaker tính sẵn trên S3.
 * Thiếu cấu hình hoặc nạp lỗi thì trả null/giữ bản cũ; RecommendationService khi đó
 * chỉ gợi ý theo danh mục và sản phẩm mới. Không bao giờ chặn request chờ S3.
 */
@Injectable()
export class RecommendationCandidatesService {
  private readonly logger = new Logger(RecommendationCandidatesService.name)
  private current: ModelCandidates | null = null
  private checkedAt = 0
  private loading: Promise<void> | null = null
  private readonly source: { bucket: string; prefix: string } | null
  private readonly read: ObjectReader | null

  constructor(
    config: ConfigService,
    @Optional()
    @Inject(RECOMMENDATION_OBJECT_READER)
    reader?: ObjectReader
  ) {
    const uri = config.get<string>("RECOMMENDATION_S3_URI")?.trim()
    let source: { bucket: string; prefix: string } | null = null
    if (uri) {
      try {
        source = parseS3Uri(uri)
      } catch (error) {
        this.logger.warn((error as Error).message)
      }
    }
    this.source = source
    this.read = source
      ? (reader ??
        s3Reader(
          config.get<string>("AWS_REGION") ??
            config.get<string>("AWS_DEFAULT_REGION")
        ))
      : null
  }

  /** Bản đang có trong bộ nhớ; quá hạn thì làm mới nền, không chờ. */
  get(now = Date.now()): ModelCandidates | null {
    if (this.source && now - this.checkedAt >= REFRESH_MS)
      void this.refresh(now)
    return this.current
  }

  /** Đọc latest.json; chỉ tải file ứng viên khi run thay đổi. Lỗi thì giữ bản cũ. */
  refresh(now = Date.now()): Promise<void> {
    if (!this.source || !this.read) return Promise.resolve()
    this.checkedAt = now
    this.loading ??= this.load().finally(() => {
      this.loading = null
    })
    return this.loading
  }

  private async load() {
    const { bucket, prefix } = this.source!
    try {
      const latestKey = prefix ? `${prefix}/latest.json` : "latest.json"
      const pointer = JSON.parse(
        (await this.read!(bucket, latestKey)).toString("utf8")
      ) as LatestPointer
      if (
        pointer.schema_version !== 1 ||
        typeof pointer.run_id !== "string" ||
        typeof pointer.candidates_key !== "string"
      )
        throw new Error("latest.json không đúng định dạng")
      if (pointer.run_id === this.current?.runId) return
      const raw = await this.read!(bucket, pointer.candidates_key)
      if (
        raw.length !== pointer.size ||
        createHash("sha256").update(raw).digest("hex") !== pointer.sha256
      )
        throw new Error("File ứng viên không khớp checksum trong latest.json")
      const data = JSON.parse(
        gunzipSync(raw).toString("utf8")
      ) as CandidatesFile
      if (
        data.schema_version !== 1 ||
        data.score_range?.[0] !== 0 ||
        data.score_range?.[1] !== 1
      )
        throw new Error("File ứng viên không đúng định dạng")
      this.current = {
        runId: pointer.run_id,
        users: toLists(data.users),
        products: toLists(data.products),
        popular: toScores(data.popular),
      }
      this.logger.log(
        `Đã nạp ứng viên run ${pointer.run_id}: ${this.current.users.size} người mua, ${this.current.products.size} sản phẩm, ${this.current.popular.size} sản phẩm phổ biến`
      )
    } catch (error) {
      this.logger.warn(
        `Không nạp được ứng viên gợi ý từ S3, chỉ gợi ý theo danh mục và sản phẩm mới: ${error instanceof Error ? error.message : String(error)}`
      )
    }
  }
}
