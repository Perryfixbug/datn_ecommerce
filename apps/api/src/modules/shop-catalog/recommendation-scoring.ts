import { normalizeText } from "./catalog-rules.js"

/**
 * Chấm điểm gợi ý lai C-013, gồm bốn thành phần:
 * (1) độ tương đồng nội dung;
 * (2) đồng tương tác có co (shrinkage) để chuyển dần từ nội dung sang CF;
 * (3) độ phổ biến giảm theo thời gian kèm trung bình Bayes của đánh giá;
 * (6) điểm theo phiên với trọng số γ^k cho sản phẩm xem gần đây;
 * cuối cùng trộn với điểm model SageMaker nạp từ S3 (0,6 model + 0,4 API).
 * Mọi hàm ở đây là hàm thuần để kiểm thử độc lập với cơ sở dữ liệu.
 */

export type RecItem = {
  id: bigint
  categoryId: bigint
  parentCategoryId: bigint | null
  /** Tên, danh mục và thẻ; dùng cho TF-IDF. */
  text: string
  /** Thuộc tính rời rạc (thẻ, thông số "tên:giá trị"); dùng cho Jaccard. */
  attributes: string[]
  /** Giá thấp nhất (VND); 0 khi chưa có biến thể. */
  price: number
  inStock: boolean
  createdAt: Date
}

export type InteractionKind = "purchase" | "cart" | "view"

export type Interaction = {
  userId: bigint
  productId: bigint
  kind: InteractionKind
  at: Date
}

export type RatingStat = { sum: number; count: number }

export type ContextItem = { id: bigint; weight: number }

export const REC = {
  /** Trọng số các thành phần nội dung: danh mục, TF-IDF, Jaccard, giá. */
  content: { category: 0.3, text: 0.3, attributes: 0.2, price: 0.2 },
  /** σ của điểm gần giá theo log: chênh 1 đơn vị log (~2,7 lần) còn e^-2. */
  priceSigma: 0.5,
  /** β của shrinkage λ = n/(n+β) giữa CF và nội dung. */
  itemBeta: 10,
  /** Trọng số loại tương tác cho độ phổ biến. */
  kindWeight: { purchase: 1, cart: 0.5, view: 0.1 } as Record<
    InteractionKind,
    number
  >,
  /** τ (ngày) của độ phổ biến giảm theo thời gian. */
  tauDays: 14,
  /** Số đánh giá ảo C của trung bình Bayes. */
  ratingPrior: 5,
  /** Tỷ trọng phổ biến và đánh giá trong điểm phổ biến. */
  popularityMix: { popularity: 0.7, rating: 0.3 },
  /** γ giảm trọng số theo thứ tự xem gần đây. */
  gamma: 0.8,
  /** β_u của λ_u = n_u/(n_u+β_u) giữa điểm theo ngữ cảnh và phổ biến. */
  userBeta: 0.5,
  /** Số sản phẩm ngữ cảnh tối đa. */
  maxContext: 20,
} as const

const DAY_MS = 86_400_000

export function tokenize(text: string): string[] {
  return normalizeText(text)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 1)
}

/** Vector TF-IDF chuẩn hóa L2; idf làm trơn ln((1+N)/(1+df)) + 1. */
export function tfidfVectors(items: Pick<RecItem, "id" | "text">[]) {
  const docs = items.map((item) => {
    const counts = new Map<string, number>()
    for (const token of tokenize(item.text))
      counts.set(token, (counts.get(token) ?? 0) + 1)
    return { id: item.id, counts }
  })
  const df = new Map<string, number>()
  for (const doc of docs)
    for (const term of doc.counts.keys()) df.set(term, (df.get(term) ?? 0) + 1)
  const total = docs.length
  const vectors = new Map<bigint, Map<string, number>>()
  for (const doc of docs) {
    const vector = new Map<string, number>()
    let norm = 0
    for (const [term, count] of doc.counts) {
      const weight =
        count * (Math.log((1 + total) / (1 + (df.get(term) ?? 0))) + 1)
      vector.set(term, weight)
      norm += weight * weight
    }
    norm = Math.sqrt(norm)
    if (norm > 0)
      for (const [term, weight] of vector) vector.set(term, weight / norm)
    vectors.set(doc.id, vector)
  }
  return vectors
}

export function cosine(a: Map<string, number>, b: Map<string, number>) {
  const [small, large] = a.size <= b.size ? [a, b] : [b, a]
  let dot = 0
  for (const [term, weight] of small) dot += weight * (large.get(term) ?? 0)
  return dot
}

export function jaccard(a: Set<string>, b: Set<string>) {
  if (!a.size || !b.size) return 0
  let common = 0
  for (const value of a) if (b.has(value)) common++
  return common / (a.size + b.size - common)
}

/** e^{-|ln p_i − ln p_j|/σ}: so theo tỷ lệ giá, không theo chênh lệch tuyệt đối. */
export function priceProximity(a: number, b: number, sigma = REC.priceSigma) {
  if (a <= 0 || b <= 0) return 0
  return Math.exp(-Math.abs(Math.log(a) - Math.log(b)) / sigma)
}

/** Cùng danh mục: 1; cùng nhánh cha (anh em hoặc cha–con): 0,5; khác: 0. */
export function categoryMatch(
  a: Pick<RecItem, "categoryId" | "parentCategoryId">,
  b: Pick<RecItem, "categoryId" | "parentCategoryId">
) {
  if (a.categoryId === b.categoryId) return 1
  if (
    (a.parentCategoryId !== null &&
      a.parentCategoryId === b.parentCategoryId) ||
    a.parentCategoryId === b.categoryId ||
    b.parentCategoryId === a.categoryId
  )
    return 0.5
  return 0
}

/** Bayes: (C·m + Σr)/(C + n); sản phẩm ít đánh giá được kéo về trung bình sàn m. */
export function bayesianRating(
  stat: RatingStat | undefined,
  mean: number,
  prior = REC.ratingPrior
) {
  return (prior * mean + (stat?.sum ?? 0)) / (prior + (stat?.count ?? 0))
}

/** Σ w_loại · e^{−Δt/τ} theo từng sản phẩm. */
export function decayedPopularity(
  interactions: Interaction[],
  now: Date,
  tauDays = REC.tauDays
) {
  const scores = new Map<bigint, number>()
  for (const row of interactions) {
    const age = Math.max(0, now.getTime() - row.at.getTime()) / DAY_MS
    const value = REC.kindWeight[row.kind] * Math.exp(-age / tauDays)
    scores.set(row.productId, (scores.get(row.productId) ?? 0) + value)
  }
  return scores
}

export type RecModel = {
  items: Map<bigint, RecItem>
  vectors: Map<bigint, Map<string, number>>
  attributes: Map<bigint, Set<string>>
  users: Map<bigint, Set<bigint>>
  popularity: Map<bigint, number>
}

/** Dựng các bảng dùng chung (TF-IDF, tập người dùng, điểm phổ biến) một lần cho mỗi lần nạp. */
export function buildModel(
  items: RecItem[],
  interactions: Interaction[],
  ratings: Map<bigint, RatingStat>,
  now: Date
): RecModel {
  const users = new Map<bigint, Set<bigint>>()
  for (const row of interactions) {
    const set = users.get(row.productId) ?? new Set<bigint>()
    set.add(row.userId)
    users.set(row.productId, set)
  }
  const decayed = decayedPopularity(interactions, now)
  const maxDecayed = Math.max(0, ...decayed.values())
  let ratingSum = 0
  let ratingCount = 0
  for (const stat of ratings.values()) {
    ratingSum += stat.sum
    ratingCount += stat.count
  }
  const mean = ratingCount ? ratingSum / ratingCount : 0
  const popularity = new Map<bigint, number>()
  for (const item of items) {
    const pop = maxDecayed > 0 ? (decayed.get(item.id) ?? 0) / maxDecayed : 0
    const rating = mean > 0 ? bayesianRating(ratings.get(item.id), mean) / 5 : 0
    popularity.set(
      item.id,
      REC.popularityMix.popularity * pop + REC.popularityMix.rating * rating
    )
  }
  return {
    items: new Map(items.map((item) => [item.id, item])),
    vectors: tfidfVectors(items),
    attributes: new Map(
      items.map((item) => [
        item.id,
        new Set(item.attributes.map(normalizeText).filter(Boolean)),
      ])
    ),
    users,
    popularity,
  }
}

/** (1) Tổng có trọng số của danh mục, TF-IDF cosine, Jaccard thuộc tính và gần giá. */
export function contentSimilarity(model: RecModel, i: bigint, j: bigint) {
  const a = model.items.get(i)
  const b = model.items.get(j)
  if (!a || !b) return 0
  const w = REC.content
  return (
    w.category * categoryMatch(a, b) +
    w.text * cosine(model.vectors.get(i)!, model.vectors.get(j)!) +
    w.attributes * jaccard(model.attributes.get(i)!, model.attributes.get(j)!) +
    w.price * priceProximity(a.price, b.price)
  )
}

/**
 * (2) s(i,j) = λ·cos_CF + (1−λ)·sim_content với λ = n_ij/(n_ij+β); n_ij là số
 * người dùng tương tác với cả hai. Sản phẩm mới (n = 0) dùng hoàn toàn nội dung.
 */
export function itemSimilarity(model: RecModel, i: bigint, j: bigint) {
  const content = contentSimilarity(model, i, j)
  const a = model.users.get(i)
  const b = model.users.get(j)
  if (!a?.size || !b?.size) return content
  let common = 0
  const [small, large] = a.size <= b.size ? [a, b] : [b, a]
  for (const user of small) if (large.has(user)) common++
  if (!common) return content
  const lambda = common / (common + REC.itemBeta)
  const cf = common / Math.sqrt(a.size * b.size)
  return lambda * cf + (1 - lambda) * content
}

/**
 * (6) Ngữ cảnh theo phiên: sản phẩm đang xem có trọng số 1, các sản phẩm vừa xem
 * và lịch sử tiếp theo nhận γ^k theo thứ tự gần đây; trùng thì giữ trọng số lớn.
 */
export function sessionContext(
  current: bigint | undefined,
  recent: bigint[],
  history: bigint[]
): ContextItem[] {
  const ordered = [...(current === undefined ? [] : [current]), ...recent]
  const seen = new Set<bigint>()
  const context: ContextItem[] = []
  for (const id of [...ordered, ...history]) {
    if (seen.has(id)) continue
    seen.add(id)
    context.push({ id, weight: REC.gamma ** context.length })
    if (context.length >= REC.maxContext) break
  }
  return context
}

/** Trọng số trộn điểm model SageMaker với điểm hiện tại của API (đã chuẩn hóa 0–1). */
export const BLEND = { model: 0.6, api: 0.4 } as const

/** Ứng viên do pipeline SageMaker tính sẵn: theo người mua và theo sản phẩm, điểm 0–1. */
export type ModelCandidates = {
  runId: string
  users: Map<bigint, Map<bigint, number>>
  products: Map<bigint, Map<bigint, number>>
}

/**
 * Điểm model cho từng ứng viên:
 * - theo người mua: điểm trong danh sách của người mua đó;
 * - theo ngữ cảnh: Σ w_i·s_i(j)/Σ w_i trên các sản phẩm ngữ cảnh có danh sách
 *   (ứng viên vắng mặt trong một danh sách tính 0);
 * - có cả hai nguồn thì lấy trung bình. Ứng viên không xuất hiện ở nguồn nào thì không có điểm model.
 */
export function modelScores(
  candidates: ModelCandidates | null,
  context: ContextItem[],
  buyerId?: bigint
): Map<bigint, number> {
  const result = new Map<bigint, number>()
  if (!candidates) return result
  const sources: Map<bigint, number>[] = []
  const user = buyerId === undefined ? undefined : candidates.users.get(buyerId)
  if (user?.size) sources.push(user)
  const lists = context.flatMap((ctx) => {
    const list = candidates.products.get(ctx.id)
    return list?.size ? [{ list, weight: ctx.weight }] : []
  })
  if (lists.length) {
    const total = lists.reduce((sum, row) => sum + row.weight, 0)
    const sums = new Map<bigint, number>()
    for (const { list, weight } of lists)
      for (const [id, score] of list)
        sums.set(id, (sums.get(id) ?? 0) + weight * score)
    sources.push(
      new Map([...sums].map(([id, value]) => [id, value / total] as const))
    )
  }
  const counts = new Map<bigint, number>()
  for (const source of sources)
    for (const [id, score] of source) {
      result.set(id, (result.get(id) ?? 0) + score)
      counts.set(id, (counts.get(id) ?? 0) + 1)
    }
  for (const [id, sum] of result) result.set(id, sum / counts.get(id)!)
  return result
}

/**
 * Xếp hạng ứng viên còn hàng:
 * điểm API = λ_u·S(j) + (1−λ_u)·P(j), với S(j) = Σ w_i·s(i,j)/Σ w_i và
 * λ_u = n_u/(n_u+β_u). Không có ngữ cảnh thì chỉ dùng điểm phổ biến P.
 * Có điểm model: chuẩn hóa điểm API về 0–1 trên các ứng viên, rồi
 * điểm cuối = 0,6·điểm model + 0,4·điểm API; ứng viên không có điểm model giữ điểm API.
 * Hòa điểm thì sản phẩm mới hơn đứng trước.
 */
export function rankRecommendations(
  model: RecModel,
  context: ContextItem[],
  exclude: Set<bigint>,
  limit: number,
  scores: Map<bigint, number> = new Map()
): bigint[] {
  const known = context.filter((item) => model.items.has(item.id))
  const weightSum = known.reduce((sum, item) => sum + item.weight, 0)
  const lambda = known.length / (known.length + REC.userBeta)
  const scored: { item: RecItem; score: number }[] = []
  for (const item of model.items.values()) {
    if (!item.inStock || exclude.has(item.id)) continue
    const popularity = model.popularity.get(item.id) ?? 0
    let score = popularity
    if (known.length) {
      let session = 0
      for (const ctx of known)
        session += ctx.weight * itemSimilarity(model, ctx.id, item.id)
      score = lambda * (session / weightSum) + (1 - lambda) * popularity
    }
    scored.push({ item, score })
  }
  if (scores.size && scored.length) {
    let low = Infinity
    let high = -Infinity
    for (const row of scored) {
      low = Math.min(low, row.score)
      high = Math.max(high, row.score)
    }
    const span = high - low
    for (const row of scored) {
      const api = span > 0 ? (row.score - low) / span : 0
      const fromModel = scores.get(row.item.id)
      row.score =
        fromModel === undefined
          ? api
          : BLEND.model * fromModel + BLEND.api * api
    }
  }
  scored.sort(
    (a, b) =>
      b.score - a.score ||
      b.item.createdAt.getTime() - a.item.createdAt.getTime() ||
      (b.item.id > a.item.id ? 1 : b.item.id < a.item.id ? -1 : 0)
  )
  return scored.slice(0, limit).map((row) => row.item.id)
}
