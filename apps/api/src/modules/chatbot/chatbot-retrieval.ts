// Truy xuất lai cho chatbot C-054: xếp hạng theo vector (cosine), theo từ khóa
// (BM25 trên văn bản bỏ dấu) và gộp hai bảng xếp hạng bằng Reciprocal Rank
// Fusion. Hàm thuần, dùng chung cho ChatbotIndexService và script đánh giá.

import { normalizeText } from "../shop-catalog/catalog-rules.js"
import { similarity, type KnowledgeKind } from "./chatbot-knowledge.js"

export type RetrievalEntry = {
  key: string
  kind: KnowledgeKind
  productId: bigint | null
  text: string
  vector: Float32Array
}

export type Match = Omit<RetrievalEntry, "vector"> & {
  /** Điểm sau khi gộp (RRF) hoặc điểm của chế độ đơn lẻ. */
  score: number
  vectorScore: number
  keywordScore: number
}

export type RetrievalMode = "vector" | "keyword" | "hybrid"

/**
 * Đoạn quá xa câu hỏi về nghĩa không vào danh sách ứng viên của vector. Cosine
 * của E5 dồn trong khoảng 0,7–0,9 nên ngưỡng chỉ loại đoạn hoàn toàn lạc đề;
 * thứ hạng do RRF quyết định. Chỉnh theo `pnpm eval:chatbot`.
 */
const MIN_VECTOR_SCORE = 0.75
/** Số ứng viên mỗi phương pháp đưa vào bước gộp. */
const CANDIDATES = 50
/** Hằng số k của RRF (Cormack và cộng sự, 2009). */
const RRF_K = 60
const BM25_K1 = 1.2
const BM25_B = 0.75

// Từ chức năng hay gặp trong câu hỏi (đã bỏ dấu). Không bỏ "ban" (bàn/bạn) hay
// "do" (đồ) vì trùng với từ chỉ sản phẩm sau khi bỏ dấu.
const STOPWORDS = new Set(
  (
    "a anh anha chi cho co cua duoc em gi giup hoi khong la lam minh mot muon " +
    "nao nay nhe nhu nhung oi sao shop the thi toi va ve voi vay"
  ).split(" ")
)

/** Âm tiết bỏ dấu (trừ từ chức năng) và cặp âm tiết liền nhau ("ban_an"). */
export function tokenize(text: string) {
  const words = normalizeText(text)
    .split(/[^a-z0-9]+/)
    .filter((word) => word && !STOPWORDS.has(word))
  const bigrams = words.slice(1).map((word, i) => `${words[i]}_${word}`)
  return [...words, ...bigrams]
}

export type KeywordIndex = {
  docs: Map<string, number>[]
  lengths: number[]
  averageLength: number
  documentFrequency: Map<string, number>
}

export function buildKeywordIndex(texts: string[]): KeywordIndex {
  const documentFrequency = new Map<string, number>()
  const docs = texts.map((text) => {
    const counts = new Map<string, number>()
    for (const token of tokenize(text))
      counts.set(token, (counts.get(token) ?? 0) + 1)
    for (const token of counts.keys())
      documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1)
    return counts
  })
  const lengths = docs.map((doc) =>
    [...doc.values()].reduce((sum, count) => sum + count, 0)
  )
  const total = lengths.reduce((sum, length) => sum + length, 0)
  return {
    docs,
    lengths,
    averageLength: docs.length ? total / docs.length : 0,
    documentFrequency,
  }
}

/** Điểm BM25 của câu hỏi với từng đoạn (0 khi không chung từ nào). */
export function keywordScores(index: KeywordIndex, query: string) {
  const terms = [...new Set(tokenize(query))]
  const size = index.docs.length
  return index.docs.map((doc, i) => {
    let score = 0
    for (const term of terms) {
      const frequency = doc.get(term)
      if (!frequency) continue
      const df = index.documentFrequency.get(term) ?? 0
      const idf = Math.log(1 + (size - df + 0.5) / (df + 0.5))
      const norm =
        BM25_K1 *
        (1 - BM25_B + (BM25_B * index.lengths[i]!) / (index.averageLength || 1))
      score += (idf * frequency * (BM25_K1 + 1)) / (frequency + norm)
    }
    return score
  })
}

/**
 * Xếp hạng đoạn tri thức cho một câu hỏi. Chế độ hybrid lấy tối đa 50 ứng viên
 * mỗi phương pháp rồi cộng 1/(60 + hạng); đoạn chỉ một phương pháp tìm thấy vẫn
 * được giữ. Kết quả cắt theo giới hạn từng loại (sản phẩm, chính sách).
 * Không có vector (embedding lỗi, ví dụ hết hạn mức) thì chỉ xếp theo từ khóa.
 */
export function rank(
  entries: RetrievalEntry[],
  index: KeywordIndex,
  query: { vector: number[] | null; text: string },
  limits: Record<KnowledgeKind, number>,
  requested: RetrievalMode = "hybrid"
): Match[] {
  const { vector } = query
  const mode = vector ? requested : "keyword"
  const vectorScores = entries.map((entry) =>
    vector ? similarity(vector, entry.vector) : 0
  )
  const keyword = keywordScores(index, query.text)
  const ranked = (scores: number[], min: number) =>
    scores
      .map((score, i) => ({ i, score }))
      .filter((item) => item.score > min)
      .sort((a, b) => b.score - a.score)
      .slice(0, CANDIDATES)

  const fused = new Map<number, number>()
  const add = (list: { i: number; score: number }[], useScore: boolean) =>
    list.forEach(({ i, score }, position) =>
      fused.set(
        i,
        (fused.get(i) ?? 0) + (useScore ? score : 1 / (RRF_K + position + 1))
      )
    )
  if (mode === "vector") add(ranked(vectorScores, MIN_VECTOR_SCORE), true)
  else if (mode === "keyword") add(ranked(keyword, 0), true)
  else {
    add(ranked(vectorScores, MIN_VECTOR_SCORE), false)
    add(ranked(keyword, 0), false)
  }

  const used: Record<KnowledgeKind, number> = { SanPham: 0, ChinhSach: 0 }
  return [...fused.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([i, score]) => {
      const entry = entries[i]!
      return {
        key: entry.key,
        kind: entry.kind,
        productId: entry.productId,
        text: entry.text,
        score,
        vectorScore: vectorScores[i]!,
        keywordScore: keyword[i]!,
      }
    })
    .filter((match) => used[match.kind]++ < limits[match.kind])
}

export type ChatTurn = { role: "user" | "model"; text: string }

/**
 * Lời nhắc viết lại câu hỏi nối tiếp thành câu truy vấn độc lập (query
 * rewriting), để "còn màu khác không?" vẫn tìm đúng sản phẩm đang bàn.
 */
export const REWRITE_PROMPT = `Bạn viết lại câu hỏi cuối của người mua trên sàn nội thất Anhà thành một câu truy vấn tìm kiếm độc lập bằng tiếng Việt.
- Thay đại từ và từ nối ("cái đó", "còn màu khác không", "rẻ hơn") bằng tên sản phẩm, loại hàng hoặc chủ đề trong lịch sử.
- Giữ nguyên mã sản phẩm, mã đơn, giá tiền, kích thước, chất liệu, màu sắc nếu có.
- Câu hỏi đã đủ nghĩa thì giữ nguyên.
- Chỉ trả về câu truy vấn, một dòng, không giải thích, không ngoặc kép.`

/** Lịch sử rút gọn và câu hỏi gửi cho bước viết lại. */
export function rewriteInput(history: ChatTurn[], question: string) {
  const lines = history
    .slice(-6)
    .map(
      (turn) =>
        `${turn.role === "user" ? "Người mua" : "Trợ lý"}: ${turn.text.slice(0, 400)}`
    )
  return `LỊCH SỬ:\n${lines.join("\n")}\n\nCÂU HỎI CUỐI: ${question}`
}

/** Dự phòng khi không gọi được model: ghép câu người mua trước đó với câu hiện tại. */
export function fallbackQuery(history: ChatTurn[], question: string) {
  const previous = history.filter((turn) => turn.role === "user").at(-1)
  return previous ? `${previous.text.slice(0, 300)} ${question}` : question
}

/** Kết quả viết lại hợp lệ: một dòng, không rỗng, không quá dài. */
export function cleanRewrite(text: string, question: string) {
  const line = text
    .split("\n")
    .map((part) => part.trim().replace(/^["'“”]+|["'“”]+$/g, ""))
    .find(Boolean)
  return line && line.length <= 500 ? line : question
}
