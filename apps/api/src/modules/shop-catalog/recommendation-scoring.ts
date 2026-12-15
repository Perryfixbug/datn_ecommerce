/**
 * Xếp hạng gợi ý C-013 dựa trên model SageMaker (LightFM + phổ biến) nạp từ S3.
 *
 * (1) Điểm model theo ngữ cảnh: M(j) = Σ 0,8^k·Model_{i_k}(j) / Σ 0,8^k trên các sản
 *     phẩm ngữ cảnh có danh sách tương tự; theo người mua: M(j) = Model_người mua(j).
 * (2) Điểm cuối: Điểm(j) = M(j) + Thưởng(j), với
 *     Thưởng(j) = b·Σ 0,8^k·[j cùng danh mục con với i_k] / Σ 0,8^k.
 *
 * Lấp chỗ theo thứ tự: danh sách theo ngữ cảnh → danh sách của người mua → sản
 * phẩm cùng danh mục con với ngữ cảnh → danh sách phổ biến của model → sản phẩm
 * mới nhất. Một số ô cuối dành cho sản phẩm mới đăng chưa có trong model.
 * Mọi hàm ở đây là hàm thuần để kiểm thử độc lập với cơ sở dữ liệu.
 */

export type RecItem = {
  id: bigint
  categoryId: bigint
  inStock: boolean
  createdAt: Date
}

export type ContextItem = { id: bigint; weight: number }

/** Ứng viên do pipeline SageMaker tính sẵn, điểm 0–1. */
export type ModelCandidates = {
  runId: string
  /** Danh sách theo người mua. */
  users: Map<bigint, Map<bigint, number>>
  /** Danh sách sản phẩm tương tự theo từng sản phẩm. */
  products: Map<bigint, Map<bigint, number>>
  /** Danh sách phổ biến chung; rỗng với file của run cũ chưa có trường này. */
  popular: Map<bigint, number>
}

const DAY_MS = 86_400_000

export const REC = {
  /** γ giảm trọng số theo thứ tự ngữ cảnh: phần tử thứ k nhận γ^k. */
  gamma: 0.8,
  /** Số sản phẩm ngữ cảnh tối đa. */
  maxContext: 20,
  /**
   * b của điểm thưởng cùng danh mục con. Giá trị tạm: mỗi danh sách model có 50
   * sản phẩm điểm 0–1, hai hạng liền kề chênh trung bình ~0,02, nên 0,1 đẩy một
   * sản phẩm lên khoảng 5 hạng. Cần chọn lại theo NDCG@10 khi có thử nghiệm offline.
   */
  categoryBonus: 0.1,
  /** Sản phẩm đăng trong số ngày này được coi là mới. */
  freshDays: 30,
  /** Số ô dành cho sản phẩm mới: 1 ô mỗi 4 gợi ý, tối đa 2. */
  freshSlotsPer: 4,
  maxFreshSlots: 2,
} as const

/**
 * Ngữ cảnh: sản phẩm đang xem, rồi sản phẩm gửi kèm (giỏ, vừa xem), rồi lịch sử
 * người mua mới nhất trước; phần tử thứ k có trọng số γ^k, trùng thì giữ lần đầu.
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

/**
 * (1) M(j) theo ngữ cảnh: trung bình có trọng số trên các sản phẩm ngữ cảnh có
 * danh sách tương tự; ứng viên vắng mặt trong một danh sách tính 0 ở danh sách đó.
 */
export function contextScores(
  candidates: ModelCandidates | null,
  context: ContextItem[]
): Map<bigint, number> {
  const result = new Map<bigint, number>()
  if (!candidates) return result
  let total = 0
  for (const ctx of context) {
    const list = candidates.products.get(ctx.id)
    if (!list?.size) continue
    total += ctx.weight
    for (const [id, score] of list)
      result.set(id, (result.get(id) ?? 0) + ctx.weight * score)
  }
  for (const [id, sum] of result) result.set(id, sum / total)
  return result
}

/**
 * Thưởng(j) = b·Σ w_k·[cùng danh mục con với i_k] / Σ w_k, chỉ tính trên các sản
 * phẩm ngữ cảnh còn công khai. Không có ngữ cảnh thì thưởng bằng 0.
 */
export function categoryBonuses(
  items: Map<bigint, RecItem>,
  context: ContextItem[]
): Map<bigint, number> {
  const byCategory = new Map<bigint, number>()
  let total = 0
  for (const ctx of context) {
    const item = items.get(ctx.id)
    if (!item) continue
    total += ctx.weight
    byCategory.set(
      item.categoryId,
      (byCategory.get(item.categoryId) ?? 0) + ctx.weight
    )
  }
  for (const [category, weight] of byCategory)
    byCategory.set(category, (REC.categoryBonus * weight) / total)
  return byCategory
}

/** Số ô cuối dành cho sản phẩm mới chưa có trong model. */
export function freshSlots(limit: number) {
  return Math.min(REC.maxFreshSlots, Math.floor(limit / REC.freshSlotsPer))
}

type Ranked = { item: RecItem; score: number }

function byScoreThenNewest(a: Ranked, b: Ranked) {
  return (
    b.score - a.score ||
    b.item.createdAt.getTime() - a.item.createdAt.getTime() ||
    (b.item.id > a.item.id ? 1 : b.item.id < a.item.id ? -1 : 0)
  )
}

/**
 * Xếp hạng ứng viên còn hàng, không thuộc tập loại trừ:
 * 1. các nguồn của model (ngữ cảnh, người mua) theo Điểm(j) = M(j) + Thưởng(j);
 * 2. sản phẩm cùng danh mục con với ngữ cảnh, thưởng cao rồi mới hơn trước;
 * 3. danh sách phổ biến của model, cũng cộng Thưởng(j);
 * 4. sản phẩm mới nhất.
 * Ô cuối (xem freshSlots) dành cho sản phẩm đăng trong freshDays ngày và chưa có
 * danh sách trong model, ưu tiên cùng danh mục với ngữ cảnh; thiếu thì trả lại cho
 * thứ tự trên. Hòa điểm thì sản phẩm mới hơn đứng trước.
 */
export function rankRecommendations(input: {
  items: Map<bigint, RecItem>
  context: ContextItem[]
  exclude: Set<bigint>
  limit: number
  candidates: ModelCandidates | null
  buyerId?: bigint
  now: Date
}): bigint[] {
  const { items, context, limit, candidates } = input
  const bonusOf = categoryBonuses(items, context)
  const bonus = (item: RecItem) => bonusOf.get(item.categoryId) ?? 0
  const rank = (scores: Map<bigint, number>) =>
    [...scores].flatMap(([id, score]) => {
      const item = items.get(id)
      return item ? [{ item, score: score + bonus(item) }] : []
    })
  const all = [...items.values()]
  const newest = all
    .map((item) => ({ item, score: 0 }))
    .sort(byScoreThenNewest)
    .map((row) => row.item.id)
  const sorted = (rows: Ranked[]) =>
    rows.sort(byScoreThenNewest).map((row) => row.item.id)

  const buyer =
    input.buyerId === undefined
      ? undefined
      : candidates?.users.get(input.buyerId)
  const ordered = [
    ...sorted(rank(contextScores(candidates, context))),
    ...sorted(rank(buyer ?? new Map())),
    ...sorted(
      all
        .filter((item) => bonus(item) > 0)
        .map((item) => ({ item, score: bonus(item) }))
    ),
    ...sorted(rank(candidates?.popular ?? new Map())),
    ...newest,
  ]
  const freshSince = input.now.getTime() - REC.freshDays * DAY_MS
  const fresh = sorted(
    all
      .filter(
        (item) =>
          item.createdAt.getTime() >= freshSince &&
          !candidates?.products.has(item.id)
      )
      .map((item) => ({ item, score: bonus(item) }))
  )

  const picked: bigint[] = []
  const used = new Set(input.exclude)
  const take = (ids: bigint[], max: number) => {
    for (const id of ids) {
      if (picked.length >= max) return
      if (used.has(id) || !items.get(id)?.inStock) continue
      used.add(id)
      picked.push(id)
    }
  }
  take(ordered, limit - freshSlots(limit))
  take(fresh, limit)
  take(ordered, limit)
  return picked
}
