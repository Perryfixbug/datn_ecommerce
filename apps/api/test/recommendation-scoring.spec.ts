import {
  bayesianRating,
  BLEND,
  buildModel,
  categoryMatch,
  contentSimilarity,
  cosine,
  decayedPopularity,
  itemSimilarity,
  jaccard,
  modelScores,
  priceProximity,
  rankRecommendations,
  REC,
  sessionContext,
  tfidfVectors,
  tokenize,
  type Interaction,
  type RecItem,
} from "../src/modules/shop-catalog/recommendation-scoring.js"

const now = new Date("2026-06-01T00:00:00.000Z")
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000)

const item = (
  id: bigint,
  categoryId: bigint,
  text: string,
  price: number,
  extra: Partial<RecItem> = {}
): RecItem => ({
  id,
  categoryId,
  parentCategoryId: categoryId === 1n ? null : 1n,
  text,
  attributes: [],
  price,
  inStock: true,
  createdAt: daysAgo(Number(id)),
  ...extra,
})

const touch = (
  userId: bigint,
  productId: bigint,
  kind: Interaction["kind"] = "purchase",
  age = 0
): Interaction => ({ userId, productId, kind, at: daysAgo(age) })

describe("Công thức gợi ý lai C-013", () => {
  it("(1) tách từ bỏ dấu và TF-IDF chuẩn hóa L2", () => {
    expect(tokenize("Ghế SOFA đơn, gỗ-sồi a")).toEqual([
      "ghe",
      "sofa",
      "don",
      "go",
      "soi",
    ])
    const vectors = tfidfVectors([
      { id: 1n, text: "sofa da" },
      { id: 2n, text: "sofa vai" },
      { id: 3n, text: "" },
    ])
    const norm = [...vectors.get(1n)!.values()].reduce((s, w) => s + w * w, 0)
    expect(norm).toBeCloseTo(1)
    expect(cosine(vectors.get(1n)!, vectors.get(1n)!)).toBeCloseTo(1)
    expect(cosine(vectors.get(1n)!, vectors.get(2n)!)).toBeGreaterThan(0)
    expect(cosine(vectors.get(1n)!, vectors.get(2n)!)).toBeLessThan(1)
    expect(vectors.get(3n)!.size).toBe(0)
  })

  it("(1) Jaccard, gần giá theo log và khớp danh mục", () => {
    expect(jaccard(new Set(["a", "b"]), new Set(["b", "c"]))).toBeCloseTo(1 / 3)
    expect(jaccard(new Set(), new Set(["a"]))).toBe(0)
    expect(priceProximity(5, 5)).toBe(1)
    // Cùng tỷ lệ giá thì cùng điểm, bất kể độ lớn tuyệt đối.
    expect(priceProximity(1e6, 2e6)).toBeCloseTo(priceProximity(1e7, 2e7))
    expect(priceProximity(0, 5)).toBe(0)
    const sofa = { categoryId: 2n, parentCategoryId: 1n }
    expect(categoryMatch(sofa, sofa)).toBe(1)
    expect(categoryMatch(sofa, { categoryId: 3n, parentCategoryId: 1n })).toBe(
      0.5
    )
    expect(
      categoryMatch(sofa, { categoryId: 1n, parentCategoryId: null })
    ).toBe(0.5)
    expect(categoryMatch(sofa, { categoryId: 9n, parentCategoryId: 8n })).toBe(
      0
    )
  })

  it("(3) trung bình Bayes kéo sản phẩm ít đánh giá về trung bình sàn", () => {
    expect(bayesianRating(undefined, 4)).toBe(4)
    const one = bayesianRating({ sum: 5, count: 1 }, 4)
    const many = bayesianRating({ sum: 480, count: 100 }, 4)
    expect(one).toBeLessThan(many)
  })

  it("(3) độ phổ biến giảm theo e^{-Δt/τ} và trọng số loại tương tác", () => {
    const scores = decayedPopularity(
      [
        touch(1n, 1n, "purchase", 0),
        touch(2n, 2n, "purchase", REC.tauDays),
        touch(3n, 3n, "view", 0),
      ],
      now
    )
    expect(scores.get(1n)).toBeCloseTo(1)
    expect(scores.get(2n)).toBeCloseTo(Math.exp(-1))
    expect(scores.get(3n)).toBeCloseTo(0.1)
  })

  it("(2) shrinkage: sản phẩm mới dùng nội dung, nhiều người chung thì nghiêng về CF", () => {
    const items = [
      item(1n, 2n, "sofa da", 5e6),
      item(2n, 3n, "ban tra", 2e6),
      item(3n, 3n, "ban an", 3e6),
    ]
    const cold = buildModel(items, [], new Map(), now)
    expect(itemSimilarity(cold, 1n, 2n)).toBeCloseTo(
      contentSimilarity(cold, 1n, 2n)
    )
    const shared = Array.from({ length: 30 }, (_, index) => [
      touch(BigInt(index), 1n),
      touch(BigInt(index), 2n),
    ]).flat()
    const warm = buildModel(items, shared, new Map(), now)
    // 30 người mua cả hai: λ = 30/40, cos = 1.
    const expected = 0.75 + 0.25 * contentSimilarity(warm, 1n, 2n)
    expect(itemSimilarity(warm, 1n, 2n)).toBeCloseTo(expected)
    expect(itemSimilarity(warm, 1n, 2n)).toBeGreaterThan(
      itemSimilarity(warm, 1n, 3n)
    )
    expect(contentSimilarity(warm, 1n, 99n)).toBe(0)
  })

  it("(6) ngữ cảnh phiên giảm γ^k, bỏ trùng và giới hạn số lượng", () => {
    expect(sessionContext(5n, [6n, 5n, 7n], [7n, 8n])).toEqual([
      { id: 5n, weight: 1 },
      { id: 6n, weight: REC.gamma },
      { id: 7n, weight: REC.gamma ** 2 },
      { id: 8n, weight: REC.gamma ** 3 },
    ])
    const many = Array.from({ length: 30 }, (_, index) => BigInt(index + 1))
    expect(sessionContext(undefined, many, [])).toHaveLength(REC.maxContext)
  })

  it("xếp hạng: không ngữ cảnh dùng phổ biến, có ngữ cảnh ưu tiên sản phẩm tương tự", () => {
    const items = [
      item(1n, 2n, "sofa da bo", 5e6),
      item(2n, 2n, "sofa goc", 6e6),
      item(3n, 4n, "den ngu", 3e5),
      item(4n, 2n, "sofa het hang", 5e6, { inStock: false }),
    ]
    const model = buildModel(
      items,
      [touch(1n, 3n), touch(2n, 3n)],
      new Map([[3n, { sum: 10, count: 2 }]]),
      now
    )
    expect(rankRecommendations(model, [], new Set(), 3)).toEqual([3n, 1n, 2n])
    expect(
      rankRecommendations(model, [{ id: 1n, weight: 1 }], new Set([1n]), 2)
    ).toEqual([2n, 3n])
    // Ngữ cảnh không có trong catalog thì quay về phổ biến.
    expect(
      rankRecommendations(model, [{ id: 99n, weight: 1 }], new Set(), 1)
    ).toEqual([3n])
  })

  it("điểm model: theo người mua, theo ngữ cảnh có trọng số, có cả hai thì lấy trung bình", () => {
    const candidates = {
      runId: "run",
      users: new Map([
        [
          7n,
          new Map([
            [2n, 0.8],
            [3n, 0.2],
          ]),
        ],
      ]),
      products: new Map([
        [
          1n,
          new Map([
            [2n, 1],
            [3n, 0.5],
          ]),
        ],
        [5n, new Map([[3n, 1]])],
      ]),
    }
    expect(modelScores(null, [{ id: 1n, weight: 1 }], 7n).size).toBe(0)
    // Chỉ người mua.
    expect(modelScores(candidates, [], 7n)).toEqual(
      new Map([
        [2n, 0.8],
        [3n, 0.2],
      ])
    )
    // Chỉ ngữ cảnh: (1·1 + 0,8·0)/1,8 cho 2n; (1·0,5 + 0,8·1)/1,8 cho 3n.
    const context = [
      { id: 1n, weight: 1 },
      { id: 5n, weight: 0.8 },
      { id: 9n, weight: 0.64 },
    ]
    const byContext = modelScores(candidates, context)
    expect(byContext.get(2n)).toBeCloseTo(1 / 1.8)
    expect(byContext.get(3n)).toBeCloseTo(1.3 / 1.8)
    // Cả hai nguồn: trung bình.
    expect(modelScores(candidates, context, 7n).get(2n)).toBeCloseTo(
      (0.8 + 1 / 1.8) / 2
    )
  })

  it("trộn 0,6 model + 0,4 API đã chuẩn hóa; ứng viên thiếu điểm model giữ điểm API", () => {
    const items = [
      item(1n, 2n, "sofa da bo", 5e6),
      item(2n, 2n, "sofa goc", 6e6),
      item(3n, 4n, "den ngu", 3e5),
      item(4n, 4n, "den ban", 3e5, { inStock: false }),
    ]
    const model = buildModel(
      items,
      [touch(1n, 3n), touch(2n, 3n)],
      new Map([[3n, { sum: 10, count: 2 }]]),
      now
    )
    // Không có điểm model: giữ thứ tự cũ (3n phổ biến nhất).
    expect(rankRecommendations(model, [], new Set(), 3, new Map())).toEqual([
      3n,
      1n,
      2n,
    ])
    // API chuẩn hóa: 3n = 1. Chỉ 2n có điểm model: 0,6 + 0,4·a(2n) < 1 nên 3n vẫn đầu,
    // còn 1n chỉ giữ điểm API a(1n) nên đứng sau 2n.
    const ranked = rankRecommendations(
      model,
      [],
      new Set(),
      3,
      new Map([[2n, 1]])
    )
    expect(ranked[0]).toBe(3n)
    expect(ranked.indexOf(2n)).toBeLessThan(ranked.indexOf(1n))
    // Sản phẩm hết hàng không quay lại dù có điểm model cao.
    expect(
      rankRecommendations(model, [], new Set(), 4, new Map([[4n, 1]]))
    ).not.toContain(4n)
    // 3n có model 0 còn 0,4·1 = 0,4; 1n có model 1 được ít nhất 0,6 nên vượt lên.
    expect(
      rankRecommendations(
        model,
        [],
        new Set(),
        1,
        new Map([
          [3n, 0],
          [1n, 1],
        ])
      )
    ).toEqual([1n])
    expect(BLEND.model + BLEND.api).toBe(1)
  })
})
