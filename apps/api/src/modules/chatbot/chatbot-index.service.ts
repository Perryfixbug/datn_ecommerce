import { Injectable } from "@nestjs/common"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { similarity, type KnowledgeKind } from "./chatbot-knowledge.js"

type Entry = {
  key: string
  kind: KnowledgeKind
  productId: bigint | null
  text: string
  vector: Float32Array
}

export type Match = Omit<Entry, "vector"> & { score: number }

/** Đọc lại bảng tri thức sau 5 phút để nhận kết quả của lần chạy index mới. */
const CACHE_MS = 5 * 60_000
/** Đoạn quá xa câu hỏi không đưa vào ngữ cảnh. */
export const MIN_SCORE = 0.3

/**
 * Kho vector trong bộ nhớ: nạp toàn bộ KienThucChatbot (vài nghìn đoạn × 768 số
 * thực) và so cosine tuần tự, đủ nhanh ở quy mô hiện tại nên không cần pgvector.
 */
@Injectable()
export class ChatbotIndexService {
  private entries: Entry[] = []
  private loadedAt = 0
  private loading: Promise<Entry[]> | null = null

  constructor(private readonly db: PrismaService) {}

  private async load(now: number) {
    if (now - this.loadedAt < CACHE_MS && this.loadedAt > 0) return this.entries
    this.loading ??= this.db.kienThucChatbot
      .findMany({
        select: {
          khoa: true,
          loai: true,
          idSanPham: true,
          noiDung: true,
          vector: true,
        },
      })
      .then((rows) => {
        this.entries = rows.map((row) => ({
          key: row.khoa,
          kind: row.loai as KnowledgeKind,
          productId: row.idSanPham,
          text: row.noiDung,
          vector: Float32Array.from(row.vector),
        }))
        this.loadedAt = now
        return this.entries
      })
      .finally(() => {
        this.loading = null
      })
    return this.loading
  }

  /** Các đoạn gần câu hỏi nhất theo từng loại, giảm dần theo độ tương đồng. */
  async search(
    query: number[],
    limits: Record<KnowledgeKind, number>,
    now = Date.now()
  ): Promise<Match[]> {
    const entries = await this.load(now)
    const scored = entries
      .map(({ vector, ...entry }) => ({
        ...entry,
        score: similarity(query, vector),
      }))
      .filter((entry) => entry.score >= MIN_SCORE)
      .sort((a, b) => b.score - a.score)
    const used: Record<KnowledgeKind, number> = { SanPham: 0, ChinhSach: 0 }
    return scored.filter((entry) => used[entry.kind]++ < limits[entry.kind])
  }
}
