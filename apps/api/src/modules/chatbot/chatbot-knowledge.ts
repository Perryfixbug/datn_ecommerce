import { createHash } from "node:crypto"

// Tri thức tĩnh và hàm thuần cho chatbot C-054 (RAG): dựng văn bản đoạn tri thức,
// định dạng embedding của gemini-embedding-2 và so khớp cosine.

export const EMBEDDING_MODEL = "gemini-embedding-2"
export const CHAT_MODEL = "gemini-3.5-flash-lite"
export const EMBEDDING_DIMENSIONS = 768

export type KnowledgeKind = "SanPham" | "ChinhSach"

export type KnowledgeChunk = {
  key: string
  kind: KnowledgeKind
  productId: bigint | null
  title: string
  text: string
}

export type ProductSource = {
  idSanPham: bigint
  tenSanPham: string
  moTa: string | null
  phanLoai: string | null
  details: unknown
  categoryPath: string[]
  storeName: string
  province: string
  variants: string[]
}

const clip = (value: string, max: number) =>
  value.length <= max ? value : value.slice(0, max - 1).trimEnd() + "…"

const squash = (value: string) => value.replace(/\s+/g, " ").trim()

/** Thông số kỹ thuật dạng {specifications: [{name, value}]} trong cột details. */
function specifications(details: unknown) {
  if (!details || typeof details !== "object") return []
  const specs = (details as { specifications?: unknown }).specifications
  if (!Array.isArray(specs)) return []
  return specs.flatMap((spec) => {
    if (!spec || typeof spec !== "object") return []
    const { name, value } = spec as { name?: unknown; value?: unknown }
    return typeof name === "string" && typeof value === "string"
      ? [`${squash(name)}: ${squash(value)}`]
      : []
  })
}

/**
 * Đoạn tri thức của một sản phẩm. Không đưa giá và tồn kho vào (thay đổi thường
 * xuyên): lúc trả lời, API đọc giá và tồn mới nhất từ DB.
 */
export function productChunk(source: ProductSource): KnowledgeChunk {
  const lines = [
    source.categoryPath.length
      ? "Danh mục: " + source.categoryPath.join(" > ")
      : "",
    source.phanLoai ? "Phân loại: " + squash(source.phanLoai) : "",
    `Gian hàng: ${source.storeName} (${source.province})`,
    source.variants.length
      ? "Lựa chọn: " + clip(source.variants.map(squash).join("; "), 300)
      : "",
    specifications(source.details).length
      ? "Thông số: " + clip(specifications(source.details).join("; "), 400)
      : "",
    source.moTa ? "Mô tả: " + clip(squash(source.moTa), 700) : "",
  ]
  return {
    key: "product:" + source.idSanPham.toString(),
    kind: "SanPham",
    productId: source.idSanPham,
    title: squash(source.tenSanPham),
    text: lines.filter(Boolean).join("\n"),
  }
}

/** Định dạng tài liệu của gemini-embedding-2 (thay cho taskType). */
export function documentInput(chunk: Pick<KnowledgeChunk, "title" | "text">) {
  return `title: ${chunk.title} | text: ${chunk.text}`
}

/** Định dạng câu truy vấn tìm kiếm của gemini-embedding-2. */
export function queryInput(question: string) {
  return `task: search result | query: ${question}`
}

export function chunkHash(chunk: Pick<KnowledgeChunk, "title" | "text">) {
  return createHash("sha256")
    .update(EMBEDDING_MODEL + "\n" + documentInput(chunk))
    .digest("hex")
}

/** Chuẩn hóa độ dài 1 (vector bị cắt còn 768 chiều không còn chuẩn hóa sẵn). */
export function normalize(vector: number[]) {
  const length = Math.sqrt(vector.reduce((sum, x) => sum + x * x, 0))
  return length > 0 ? vector.map((x) => x / length) : vector
}

/** Tích vô hướng của hai vector đã chuẩn hóa = độ tương đồng cosine. */
export function similarity(a: ArrayLike<number>, b: ArrayLike<number>) {
  let sum = 0
  const n = Math.min(a.length, b.length)
  for (let i = 0; i < n; i++) sum += a[i]! * b[i]!
  return sum
}
