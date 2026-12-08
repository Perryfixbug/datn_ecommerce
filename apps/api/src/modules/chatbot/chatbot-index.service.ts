import { Injectable } from "@nestjs/common"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import {
  EMBEDDING_DIMENSIONS,
  type KnowledgeKind,
} from "./chatbot-knowledge.js"
import {
  buildKeywordIndex,
  rank,
  type KeywordIndex,
  type Match,
  type RetrievalEntry,
  type RetrievalMode,
} from "./chatbot-retrieval.js"

export type { Match }

/** Đọc lại bảng tri thức sau 5 phút để nhận kết quả của lần chạy index mới. */
const CACHE_MS = 5 * 60_000

type Loaded = { entries: RetrievalEntry[]; keywords: KeywordIndex }

/**
 * Kho tri thức trong bộ nhớ: nạp toàn bộ KienThucChatbot (vài nghìn đoạn × 384
 * số thực) kèm chỉ mục từ khóa BM25, rồi xếp hạng lai vector + từ khóa. Đủ nhanh
 * ở quy mô hiện tại nên chưa cần pgvector.
 */
@Injectable()
export class ChatbotIndexService {
  private loaded: Loaded = {
    entries: [],
    keywords: buildKeywordIndex([]),
  }
  private loadedAt = 0
  private loading: Promise<Loaded> | null = null

  constructor(private readonly db: PrismaService) {}

  private async load(now: number) {
    if (now - this.loadedAt < CACHE_MS && this.loadedAt > 0) return this.loaded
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
        const entries = rows.map((row) => ({
          key: row.khoa,
          kind: row.loai as KnowledgeKind,
          productId: row.idSanPham,
          text: row.noiDung,
          // Vector của model cũ (khác số chiều) bỏ qua cho tới khi index lại;
          // đoạn đó vẫn tìm được theo từ khóa.
          vector:
            row.vector.length === EMBEDDING_DIMENSIONS
              ? Float32Array.from(row.vector)
              : new Float32Array(0),
        }))
        this.loaded = {
          entries,
          keywords: buildKeywordIndex(entries.map((entry) => entry.text)),
        }
        this.loadedAt = now
        return this.loaded
      })
      .finally(() => {
        this.loading = null
      })
    return this.loading
  }

  /** Các đoạn liên quan nhất theo từng loại, xếp hạng lai vector + từ khóa. */
  async search(
    query: { vector: number[] | null; text: string },
    limits: Record<KnowledgeKind, number>,
    now = Date.now(),
    mode: RetrievalMode = "hybrid"
  ): Promise<Match[]> {
    const { entries, keywords } = await this.load(now)
    return rank(entries, keywords, query, limits, mode)
  }
}
