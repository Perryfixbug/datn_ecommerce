import {
  categoryBonuses,
  contextScores,
  freshSlots,
  rankRecommendations,
  REC,
  sessionContext,
  type ModelCandidates,
  type RecItem,
} from "../src/modules/shop-catalog/recommendation-scoring.js"

const now = new Date("2026-06-01T00:00:00.000Z")
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000)

// Mặc định sản phẩm đăng đã lâu (ngoài 30 ngày) để không chiếm ô sản phẩm mới.
const item = (
  id: bigint,
  categoryId: bigint,
  extra: Partial<RecItem> = {}
): RecItem => ({
  id,
  categoryId,
  inStock: true,
  createdAt: daysAgo(100 + Number(id)),
  ...extra,
})
const catalog = (...rows: RecItem[]) =>
  new Map(rows.map((row) => [row.id, row]))
const scores = (rows: [bigint, number][]) => new Map(rows)
const model = (extra: Partial<ModelCandidates> = {}): ModelCandidates => ({
  runId: "run-1",
  users: new Map(),
  products: new Map(),
  popular: new Map(),
  ...extra,
})
const rank = (
  items: Map<bigint, RecItem>,
  options: Partial<Parameters<typeof rankRecommendations>[0]> = {}
) =>
  rankRecommendations({
    items,
    context: [],
    exclude: new Set(),
    limit: 3,
    candidates: null,
    now,
    ...options,
  })

describe("Ngữ cảnh gợi ý", () => {
  it("sản phẩm đang xem trước, rồi sản phẩm gửi kèm, rồi lịch sử; trùng giữ lần đầu, trọng số 0,8^k", () => {
    expect(sessionContext(1n, [2n, 1n], [3n, 2n])).toEqual([
      { id: 1n, weight: 1 },
      { id: 2n, weight: 0.8 },
      { id: 3n, weight: 0.8 ** 2 },
    ])
  })

  it("giữ tối đa 20 sản phẩm", () => {
    const recent = Array.from({ length: 30 }, (_, index) => BigInt(index + 1))
    expect(sessionContext(undefined, recent, [])).toHaveLength(REC.maxContext)
  })
})

describe("Điểm model theo ngữ cảnh", () => {
  it("trung bình có trọng số trên các sản phẩm ngữ cảnh có danh sách; vắng mặt tính 0", () => {
    const candidates = model({
      products: new Map([
        [
          1n,
          scores([
            [10n, 1],
            [11n, 0.5],
          ]),
        ],
        [2n, scores([[10n, 0.5]])],
      ]),
    })
    const result = contextScores(candidates, [
      { id: 1n, weight: 1 },
      { id: 2n, weight: 0.8 },
      // Sản phẩm 3 ngoài model: không làm loãng điểm của hai danh sách kia.
      { id: 3n, weight: 0.64 },
    ])
    expect(result.get(10n)).toBeCloseTo((1 * 1 + 0.8 * 0.5) / 1.8)
    expect(result.get(11n)).toBeCloseTo((1 * 0.5) / 1.8)
  })

  it("không có model hoặc không sản phẩm ngữ cảnh nào có danh sách thì rỗng", () => {
    expect(contextScores(null, [{ id: 1n, weight: 1 }]).size).toBe(0)
    expect(contextScores(model(), [{ id: 1n, weight: 1 }]).size).toBe(0)
  })
})

describe("Điểm thưởng cùng danh mục con", () => {
  it("b × tỷ trọng ngữ cảnh thuộc danh mục; bỏ sản phẩm ngữ cảnh không công khai", () => {
    const items = catalog(item(1n, 7n), item(2n, 8n))
    const bonus = categoryBonuses(items, [
      { id: 1n, weight: 1 },
      { id: 2n, weight: 0.8 },
      { id: 99n, weight: 0.64 },
    ])
    expect(bonus.get(7n)).toBeCloseTo((REC.categoryBonus * 1) / 1.8)
    expect(bonus.get(8n)).toBeCloseTo((REC.categoryBonus * 0.8) / 1.8)
  })

  it("không có ngữ cảnh thì không có thưởng", () => {
    expect(categoryBonuses(catalog(item(1n, 7n)), []).size).toBe(0)
  })
})

describe("Xếp hạng", () => {
  it("điểm cuối = điểm model + thưởng: thưởng chỉ đổi thứ tự khi điểm model sát nhau", () => {
    const items = catalog(
      item(1n, 7n),
      item(10n, 8n),
      item(11n, 7n),
      item(12n, 8n)
    )
    const candidates = model({
      products: new Map([
        [
          1n,
          scores([
            [10n, 0.95],
            [11n, 0.9],
            [12n, 0.5],
          ]),
        ],
      ]),
    })
    // 11 cùng danh mục với sản phẩm đang xem: 0,9 + 0,1 vượt 0,95; 12 kém xa nên vẫn sau.
    expect(
      rank(items, {
        context: [{ id: 1n, weight: 1 }],
        exclude: new Set([1n]),
        candidates,
      })
    ).toEqual([11n, 10n, 12n])
  })

  it("lấp chỗ: ngữ cảnh → người mua → cùng danh mục → phổ biến → mới nhất", () => {
    const items = catalog(
      item(1n, 7n),
      item(20n, 8n),
      item(30n, 9n),
      item(40n, 7n),
      item(50n, 9n),
      item(60n, 9n, { createdAt: daysAgo(40) })
    )
    const candidates = model({
      products: new Map([[1n, scores([[20n, 0.2]])]]),
      users: new Map([[5n, scores([[30n, 0.9]])]]),
      popular: scores([[50n, 1]]),
    })
    expect(
      rank(items, {
        context: [{ id: 1n, weight: 1 }],
        exclude: new Set([1n]),
        candidates,
        buyerId: 5n,
        limit: 3,
      })
    ).toEqual([20n, 30n, 40n])
    expect(
      rank(items, {
        context: [{ id: 1n, weight: 1 }],
        exclude: new Set([1n]),
        candidates,
        buyerId: 5n,
        limit: 5,
      }).slice(3)
    ).toEqual([50n, 60n])
  })

  it("bỏ sản phẩm hết hàng, bị loại trừ hoặc không còn công khai", () => {
    const items = catalog(
      item(1n, 7n),
      item(2n, 7n, { inStock: false }),
      item(3n, 7n)
    )
    const candidates = model({
      popular: scores([
        [2n, 1],
        [99n, 1],
        [3n, 0.5],
        [1n, 0.4],
      ]),
    })
    expect(
      rank(items, { exclude: new Set([1n]), candidates, limit: 3 })
    ).toEqual([3n])
  })

  it("dành ô cuối cho sản phẩm mới đăng chưa có trong model, ưu tiên cùng danh mục", () => {
    const items = catalog(
      item(1n, 7n),
      item(10n, 8n),
      item(11n, 8n),
      item(12n, 8n),
      item(13n, 8n),
      // Mới đăng: 70 khác danh mục, 71 cùng danh mục; 72 mới nhưng đã có trong model.
      item(70n, 8n, { createdAt: daysAgo(1) }),
      item(71n, 7n, { createdAt: daysAgo(5) }),
      item(72n, 7n, { createdAt: daysAgo(2) })
    )
    const candidates = model({
      products: new Map([
        [
          1n,
          scores([
            [10n, 0.9],
            [11n, 0.8],
            [12n, 0.7],
            [13n, 0.6],
          ]),
        ],
        [72n, scores([[10n, 1]])],
      ]),
    })
    const result = rank(items, {
      context: [{ id: 1n, weight: 1 }],
      exclude: new Set([1n]),
      candidates,
      limit: 4,
    })
    // limit 4 → 1 ô sản phẩm mới, ở cuối.
    expect(result).toEqual([10n, 11n, 12n, 71n])
  })

  it("thiếu sản phẩm mới thì ô dành riêng trả lại cho thứ tự thường", () => {
    // Không ai mới đăng: cả 4 ô theo thứ tự thường (mới nhất trước).
    const items = catalog(
      item(1n, 7n),
      item(2n, 7n),
      item(3n, 8n),
      item(4n, 8n)
    )
    expect(rank(items, { limit: 4 })).toEqual([1n, 2n, 3n, 4n])
  })

  it("số ô sản phẩm mới: 1 ô mỗi 4 gợi ý, tối đa 2", () => {
    expect([1, 3, 4, 7, 8, 30].map(freshSlots)).toEqual([0, 0, 1, 1, 2, 2])
  })
})
