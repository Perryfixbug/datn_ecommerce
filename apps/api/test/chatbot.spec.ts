import "reflect-metadata"
import { ConfigService } from "@nestjs/config"
import { NotFoundException, type INestApplication } from "@nestjs/common"
import { Test } from "@nestjs/testing"
import { ApiError, type Content, type FunctionCall } from "@google/genai"
import request from "supertest"
import { ShopChatbotAskResponse } from "../../../packages/api-contract/src/generated/shop.js"
import type { PrismaClient } from "../generated/prisma/client.js"
import { ApiExceptionFilter } from "../src/common/filters/api-exception.filter.js"
import { PrismaService } from "../src/infrastructure/database/prisma.service.js"
import { RedisService } from "../src/infrastructure/redis/redis.service.js"
import { AccessTokenGuard } from "../src/modules/auth/access-token.guard.js"
import { JwtService } from "../src/modules/auth/jwt.service.js"
import {
  ChatbotIndexService,
  type Match,
} from "../src/modules/chatbot/chatbot-index.service.js"
import {
  REWRITE_PROMPT,
  buildKeywordIndex,
  cleanRewrite,
  fallbackQuery,
  keywordScores,
  rank,
  tokenize,
} from "../src/modules/chatbot/chatbot-retrieval.js"
import { syncKnowledge } from "../src/modules/chatbot/chatbot-indexer.js"
import {
  PLATFORM_POLICIES,
  POLICIES,
} from "../src/modules/chatbot/chatbot-policies.js"
import {
  EMBEDDING_DIMENSIONS,
  chunkHash,
  documentInput,
  normalize,
  productChunk,
  queryInput,
  similarity,
} from "../src/modules/chatbot/chatbot-knowledge.js"
import { ChatbotController } from "../src/modules/chatbot/chatbot.controller.js"
import {
  ChatbotService,
  PER_MINUTE,
  SYSTEM_PROMPT,
  matchCategory,
  mentionedProducts,
} from "../src/modules/chatbot/chatbot.service.js"
import { EmbeddingService } from "../src/modules/chatbot/embedding.service.js"
import { meanPool } from "../src/modules/chatbot/local-embedder.js"
import {
  GeminiClientService,
  type GenerateInput,
  type GenerateResult,
} from "../src/modules/chatbot/gemini-client.service.js"
import { ShopCatalogService } from "../src/modules/shop-catalog/shop-catalog.service.js"
import { ShopOrdersService } from "../src/modules/shop-orders/shop-orders.service.js"

const BUYER = 2n
const OTHER_BUYER = 3n

const card = (code: string, extra: Record<string, unknown> = {}) => ({
  productId: code === "SPSOFA1" ? "101" : "102",
  code,
  name: code === "SPSOFA1" ? "Sofa vải xám" : "Bàn trà gỗ sồi",
  image: null,
  price: "4500000",
  maxPrice: "5200000",
  inStock: true,
  storeId: "10",
  storeCode: "CHANHA1",
  storeName: "Nội thất Anhà",
  provinceName: "Hà Nội",
  ratingAverage: 4.5,
  reviewCount: 12,
  soldCount: 30,
  ...extra,
})

const order = {
  orderId: "500",
  storeId: "10",
  storeName: "Nội thất Anhà",
  orderCode: "DH1",
  storeOrderCode: "DS1",
  placedAt: "2026-12-01T03:00:00.000Z",
  status: "DangGiao",
  paymentMethod: "COD",
  paymentStatus: "Cho",
  total: "4530000",
  items: [{ name: "Sofa vải xám", variantName: "Xám", quantity: 1 }],
  latestEvent: { title: "Gian hàng đã bàn giao cho đơn vị vận chuyển" },
  returnStatus: null,
}

type Fakes = ReturnType<typeof fakes>

function fakes() {
  const generated: GenerateInput[] = []
  const replies: GenerateResult[] = []
  const embedded: string[][] = []
  const ordersCalls: { buyer: bigint; query: unknown }[] = []
  const codeCalls: { buyer: bigint; code: string }[] = []
  const counters = new Map<string, number>()
  const searches: { vector: number[]; text: string }[] = []
  const listCalls: Record<string, unknown>[] = []
  const matches: Match[] = [
    {
      key: "product:101",
      kind: "SanPham",
      productId: 101n,
      text: "Sofa vải xám\nDanh mục: Phòng khách > Sofa\nMô tả: Sofa 3 chỗ",
      score: 0.8,
      vectorScore: 0.5,
      keywordScore: 0,
    },
    {
      key: "product:102",
      kind: "SanPham",
      productId: 102n,
      text: "Bàn trà gỗ sồi\nMô tả: Bàn trà",
      score: 0.6,
      vectorScore: 0.5,
      keywordScore: 0,
    },
    {
      key: "policy:hoan-hang",
      kind: "ChinhSach",
      productId: null,
      text: "Trả hàng và hoàn tiền\nTrong vòng 7 ngày",
      score: 0.5,
      vectorScore: 0.5,
      keywordScore: 0,
    },
  ]
  return {
    generated,
    replies,
    embedded,
    ordersCalls,
    codeCalls,
    counters,
    matches,
    searches,
    listCalls,
    embedding: {
      embed: async (texts: string[]) => {
        embedded.push(texts)
        return texts.map(() => [1, 0])
      },
    },
    gemini: {
      assertConfigured: () => "test-key",
      generate: async (input: GenerateInput) => {
        // Chụp lại contents tại thời điểm gọi vì service tiếp tục thêm lượt.
        generated.push({ ...input, contents: [...input.contents] })
        return replies.shift() ?? { content: null, text: "Mặc định", calls: [] }
      },
    },
    index: {
      search: async (query: { vector: number[] | null; text: string }) => {
        searches.push(query)
        return matches
      },
    },
    catalog: {
      cards: async (ids: bigint[]) =>
        ids.map((id) => card(id === 101n ? "SPSOFA1" : "SPBAN2")),
      listProducts: async (input: Record<string, unknown>) => {
        listCalls.push(input)
        return {
          items: input.maxPrice ? [card("SPGHE3", { price: "900000" })] : [],
          nextCursor: null,
        }
      },
    },
    orders: {
      list: async (buyer: bigint, query: unknown) => {
        ordersCalls.push({ buyer, query })
        return { total: 1, nextCursor: null, items: [order] }
      },
      detailByCode: async (buyer: bigint, code: string) => {
        codeCalls.push({ buyer, code })
        if (code !== "DS1") throw new NotFoundException()
        return {
          ...order,
          trackingCode: "GHN123",
          timestamps: {
            expectedDeliveryDate: "2026-12-05",
            returnDeadlineAt: null,
          },
          cancellation: null,
          refund: null,
          timeline: [
            { occurredAt: "2026-12-01T03:00:00.000Z", title: "Đặt hàng" },
          ],
        }
      },
    },
    redis: {
      isBlacklisted: async () => false,
      reserveRecoveryRequest: async (key: string, limit: number) => {
        const next = (counters.get(key) ?? 0) + 1
        counters.set(key, next)
        return next <= limit
      },
    },
  }
}

async function createApp(
  state: Fakes,
  env: Record<string, string> = { GEMINI_API_KEY: "test-key" }
) {
  const module = await Test.createTestingModule({
    controllers: [ChatbotController],
    providers: [
      ChatbotService,
      AccessTokenGuard,
      JwtService,
      { provide: GeminiClientService, useValue: state.gemini },
      { provide: EmbeddingService, useValue: state.embedding },
      { provide: ChatbotIndexService, useValue: state.index },
      { provide: ShopCatalogService, useValue: state.catalog },
      { provide: ShopOrdersService, useValue: state.orders },
      { provide: RedisService, useValue: state.redis },
      {
        provide: PrismaService,
        // Guard đọc trạng thái tài khoản: 9 là người bán, còn lại người mua.
        useValue: {
          danhMuc: {
            findMany: async () => [
              { idDanhMuc: 7n, tenDanhMuc: "Phòng khách" },
              { idDanhMuc: 8n, tenDanhMuc: "Ghế" },
              { idDanhMuc: 9n, tenDanhMuc: "Ghế văn phòng" },
            ],
          },
          nguoiDung: {
            findUnique: async ({
              where,
            }: {
              where: { idNguoiDung: bigint }
            }) => ({
              trangThai: "HoatDong",
              authVersion: 0,
              vaiTro: where.idNguoiDung === 9n ? "NguoiBan" : "NguoiMua",
            }),
          },
        },
      },
      {
        provide: ConfigService,
        useValue: new ConfigService({
          JWT_SECRET: "test-only-secret-for-chatbot-0000000000",
          ...env,
        }),
      },
    ],
  }).compile()
  const app: INestApplication = module.createNestApplication()
  app.setGlobalPrefix("api/v1")
  app.useGlobalFilters(new ApiExceptionFilter())
  await app.init()
  const jwt = module.get(JwtService)
  const token = (id: bigint, role = "NguoiMua") =>
    jwt
      .signAccessToken({
        id: id.toString(),
        role,
        email: `u${id}@example.test`,
        name: `U${id}`,
      })
      .then((value) => `Bearer ${value}`)
  return { app, token }
}

const PATH = "/api/v1/chatbot/messages"
const lastUserText = (contents: Content[]) =>
  contents[contents.length - 1]?.parts?.[0]?.text ?? ""

describe("C-054 chatbot", () => {
  let state: Fakes
  let app: INestApplication
  let token: (id: bigint, role?: string) => Promise<string>

  beforeEach(async () => {
    state = fakes()
    ;({ app, token } = await createApp(state))
  })
  afterEach(() => app.close())

  it("chỉ người mua đã đăng nhập được hỏi", async () => {
    await request(app.getHttpServer())
      .post(PATH)
      .send({ message: "Chào" })
      .expect(401)
    const seller = await request(app.getHttpServer())
      .post(PATH)
      .set("Authorization", await token(9n, "NguoiBan"))
      .send({ message: "Chào" })
      .expect(403)
    expect(seller.body.error.code).toBe("FORBIDDEN")
    expect(state.generated).toHaveLength(0)
  })

  it("kiểm tra câu hỏi và lịch sử theo hợp đồng", async () => {
    const auth = await token(BUYER)
    for (const body of [
      { message: "" },
      { message: "x".repeat(501) },
      {
        message: "Chào",
        history: Array.from({ length: 11 }, () => ({
          role: "user",
          text: "a",
        })),
      },
      { message: "Chào", history: [{ role: "system", text: "a" }] },
    ])
      await request(app.getHttpServer())
        .post(PATH)
        .set("Authorization", auth)
        .send(body)
        .expect(400)
    expect(state.generated).toHaveLength(0)
  })

  it("trả lời từ ngữ cảnh RAG và kèm thẻ sản phẩm được nhắc", async () => {
    // Lượt đầu là bước viết lại câu truy vấn theo lịch sử.
    state.replies.push(
      { content: null, text: '"Sofa vải cho phòng khách"\n', calls: [] },
      {
        content: null,
        text: "Bạn tham khảo [SPSOFA1] giá 4.500.000đ.",
        calls: [],
      }
    )
    const response = await request(app.getHttpServer())
      .post(PATH)
      .set("Authorization", await token(BUYER))
      .send({
        message: "  Tư vấn sofa phòng khách  ",
        history: [
          { role: "user", text: "Chào bạn" },
          { role: "model", text: "Chào bạn, mình giúp gì được?" },
        ],
      })
      .expect(200)
    const body = ShopChatbotAskResponse.parse(response.body)
    expect(body.reply).toContain("[SPSOFA1]")
    expect(body.products.map((product) => product.code)).toEqual(["SPSOFA1"])
    const [rewrite, call] = state.generated
    expect(rewrite!.system).toBe(REWRITE_PROMPT)
    expect(rewrite!.tools).toEqual([])
    expect(lastUserText(rewrite!.contents)).toContain(
      "CÂU HỎI CUỐI: Tư vấn sofa phòng khách"
    )
    expect(state.embedded).toEqual([[queryInput("Sofa vải cho phòng khách")]])
    expect(state.searches).toEqual([
      { vector: [1, 0], text: "Sofa vải cho phòng khách" },
    ])

    expect(call!.system).toBe(SYSTEM_PROMPT)
    expect(call!.tools.map((tool) => tool.name)).toEqual([
      "search_products",
      "list_my_orders",
      "get_my_order",
    ])
    expect(call!.contents.slice(0, 2)).toEqual([
      { role: "user", parts: [{ text: "Chào bạn" }] },
      { role: "model", parts: [{ text: "Chào bạn, mình giúp gì được?" }] },
    ])
    const prompt = lastUserText(call!.contents)
    expect(prompt).toContain(
      "[SPSOFA1] Sofa vải xám | Giá: 4.500.000đ – 5.200.000đ"
    )
    expect(prompt).toContain("Còn hàng")
    expect(prompt).toContain("Danh mục: Phòng khách > Sofa")
    expect(prompt).toContain("Trả hàng và hoàn tiền: Trong vòng 7 ngày")
    expect(prompt).toContain("CÂU HỎI: Tư vấn sofa phòng khách")
  })

  it("viết lại lỗi thì ghép câu người mua trước đó để truy xuất", async () => {
    const generate = state.gemini.generate
    state.gemini.generate = async (input: GenerateInput) => {
      if (input.system === REWRITE_PROMPT) throw new Error("quá tải")
      return generate(input)
    }
    await request(app.getHttpServer())
      .post(PATH)
      .set("Authorization", await token(BUYER))
      .send({
        message: "Còn màu khác không?",
        history: [
          { role: "user", text: "Sofa vải xám" },
          { role: "model", text: "Có [SPSOFA1]" },
        ],
      })
      .expect(200)
    expect(state.searches[0]!.text).toBe("Sofa vải xám Còn màu khác không?")
  })

  it("model embedding lỗi thì vẫn trả lời, chỉ tìm theo từ khóa", async () => {
    state.embedding.embed = async () => {
      throw new Error("chưa tải được model")
    }
    state.replies.push({ content: null, text: "Có [SPSOFA1]", calls: [] })
    const response = await request(app.getHttpServer())
      .post(PATH)
      .set("Authorization", await token(BUYER))
      .send({ message: "Sofa vải" })
      .expect(200)
    expect(response.body.reply).toBe("Có [SPSOFA1]")
    expect(state.searches[0]).toEqual({ vector: null, text: "Sofa vải" })
  })

  it("search_products lọc theo danh mục, giá, còn hàng và hiện thẻ tìm được", async () => {
    const modelTurn: Content = {
      role: "model",
      parts: [{ functionCall: { name: "search_products" } }],
    }
    state.replies.push(
      {
        content: modelTurn,
        text: "",
        calls: [
          {
            id: "s1",
            name: "search_products",
            args: {
              query: "ghế xoay",
              category: "ghe van phong",
              minPrice: 1_000_000,
              maxPrice: 500_000,
              sort: "priceAsc",
            },
          },
          { id: "s2", name: "search_products", args: { query: "xyz" } },
        ],
      },
      { content: null, text: "Rẻ nhất là [SPGHE3].", calls: [] }
    )
    const response = await request(app.getHttpServer())
      .post(PATH)
      .set("Authorization", await token(BUYER))
      .send({ message: "Ghế văn phòng dưới 1 triệu" })
      .expect(200)
    // Câu đầu không có lịch sử: không gọi bước viết lại.
    expect(state.generated[0]!.system).toBe(SYSTEM_PROMPT)
    // Hai lời gọi chạy song song nên không cố định thứ tự.
    expect(state.listCalls).toHaveLength(2)
    expect(state.listCalls).toEqual(
      expect.arrayContaining([
        {
          q: "ghế xoay",
          categoryId: "9",
          minPrice: "500000",
          maxPrice: "1000000",
          stockStatus: "ConHang",
          sort: "priceAsc",
          limit: 5,
        },
        {
          q: "xyz",
          categoryId: undefined,
          minPrice: undefined,
          maxPrice: undefined,
          stockStatus: "ConHang",
          sort: "relevance",
          limit: 5,
        },
      ])
    )
    const parts = state.generated[1]!.contents.at(-1)!.parts!
    const outputs = parts.map(
      (part) =>
        (part.functionResponse!.response as { output: Record<string, unknown> })
          .output
    )
    expect(outputs[0]).toMatchObject({ category: "Ghế văn phòng", count: 1 })
    expect(String((outputs[0]!.products as string[])[0])).toContain("[SPGHE3]")
    expect(outputs[1]).toMatchObject({ count: 0, hint: expect.any(String) })
    expect(response.body.products.map((p: { code: string }) => p.code)).toEqual(
      ["SPGHE3"]
    )
  })

  it("tra đơn qua công cụ chỉ trong tài khoản của phiên", async () => {
    const modelTurn: Content = {
      role: "model",
      parts: [
        {
          functionCall: { id: "c1", name: "list_my_orders", args: {} },
          thoughtSignature: "sig",
        },
      ],
    }
    const call: FunctionCall = {
      id: "c1",
      name: "list_my_orders",
      args: { status: "DangGiao", limit: 50 },
    }
    state.replies.push(
      { content: modelTurn, text: "", calls: [call] },
      { content: null, text: "Đơn DS1 đang giao.", calls: [] }
    )
    const response = await request(app.getHttpServer())
      .post(PATH)
      .set("Authorization", await token(BUYER))
      .send({ message: "Đơn của tôi đến đâu rồi?" })
      .expect(200)
    expect(response.body.reply).toBe("Đơn DS1 đang giao.")
    expect(response.body.products).toEqual([])
    // limit ngoài 1–10 về mặc định 5; người mua lấy từ phiên.
    expect(state.ordersCalls).toEqual([
      { buyer: BUYER, query: { limit: 5, status: "DangGiao" } },
    ])
    const second = state.generated[1]!.contents
    // Giữ nguyên lượt model (kể cả chữ ký suy luận) trước kết quả công cụ.
    expect(second[second.length - 2]).toEqual(modelTurn)
    const toolTurn = second[second.length - 1]!
    expect(toolTurn.role).toBe("user")
    const result = toolTurn.parts![0]!.functionResponse!
    expect(result.id).toBe("c1")
    expect(result.name).toBe("list_my_orders")
    expect(result.response).toMatchObject({
      output: {
        total: 1,
        orders: [
          {
            storeOrderCode: "DS1",
            status: "Đang giao",
            total: "4.530.000đ",
            items: ["Sofa vải xám (Xám) × 1"],
          },
        ],
      },
    })
    expect(JSON.stringify(result.response)).not.toContain(
      OTHER_BUYER.toString() + "@"
    )
  })

  it("đơn không thuộc tài khoản trả lỗi cho model, không lộ dữ liệu", async () => {
    state.replies.push(
      {
        content: { role: "model", parts: [] },
        text: "",
        calls: [
          { id: "a", name: "get_my_order", args: { storeOrderCode: "DS9" } },
          { id: "b", name: "get_my_order", args: { storeOrderCode: "DS1" } },
          { id: "c", name: "get_my_order", args: { storeOrderCode: "x y" } },
          { id: "d", name: "drop_tables", args: {} },
        ],
      },
      { content: null, text: "Không tìm thấy đơn DS9.", calls: [] }
    )
    await request(app.getHttpServer())
      .post(PATH)
      .set("Authorization", await token(BUYER))
      .send({ message: "Đơn DS9 và DS1 sao rồi?" })
      .expect(200)
    expect(state.codeCalls).toEqual([
      { buyer: BUYER, code: "DS9" },
      { buyer: BUYER, code: "DS1" },
    ])
    const contents = state.generated[1]!.contents
    const outputs = contents[contents.length - 1]!.parts!.map(
      (part) => part.functionResponse!.response
    )
    expect(outputs[0]).toEqual({
      output: { error: "Không tìm thấy đơn này trong tài khoản" },
    })
    expect(outputs[1]).toMatchObject({
      output: {
        storeOrderCode: "DS1",
        trackingCode: "GHN123",
        timeline: ["2026-12-01T03:00:00.000Z: Đặt hàng"],
      },
    })
    expect(outputs[2]).toEqual({
      output: { error: "Mã đơn shop không hợp lệ" },
    })
    expect(outputs[3]).toEqual({ output: { error: "Công cụ không tồn tại" } })
  })

  it("giới hạn vòng gọi công cụ rồi buộc trả lời", async () => {
    const loop = {
      content: { role: "model", parts: [] },
      text: "",
      calls: [{ id: "x", name: "list_my_orders", args: {} }],
    }
    state.replies.push(loop, loop, loop, {
      content: null,
      text: "",
      calls: [],
    })
    const response = await request(app.getHttpServer())
      .post(PATH)
      .set("Authorization", await token(BUYER))
      .send({ message: "Đơn hàng" })
      .expect(200)
    expect(state.generated).toHaveLength(4)
    expect(state.generated[3]!.tools).toEqual([])
    // Model không trả chữ: dùng câu trả lời dự phòng.
    expect(response.body.reply).toContain("chưa trả lời được")
  })

  it("giới hạn 10 câu mỗi phút cho mỗi người mua", async () => {
    const auth = await token(BUYER)
    for (let i = 0; i < PER_MINUTE; i++)
      await request(app.getHttpServer())
        .post(PATH)
        .set("Authorization", auth)
        .send({ message: "Chào" })
        .expect(200)
    const limited = await request(app.getHttpServer())
      .post(PATH)
      .set("Authorization", auth)
      .send({ message: "Chào" })
      .expect(429)
    expect(limited.body.error.code).toBe("CHATBOT_RATE_LIMITED")
    // Người mua khác không bị ảnh hưởng.
    await request(app.getHttpServer())
      .post(PATH)
      .set("Authorization", await token(OTHER_BUYER))
      .send({ message: "Chào" })
      .expect(200)
  })

  it("thiếu GEMINI_API_KEY trả 503 và không tính lượt", async () => {
    await app.close()
    state = fakes()
    // GeminiClientService thật, không có khóa: báo lỗi cấu hình trước khi gọi mạng.
    const real = new GeminiClientService(new ConfigService({}))
    ;({ app, token } = await createAppWithGemini(state, real))
    const response = await request(app.getHttpServer())
      .post(PATH)
      .set("Authorization", await token(BUYER))
      .send({ message: "Chào" })
      .expect(503)
    expect(response.body.error.code).toBe("CHATBOT_UNAVAILABLE")
    expect(state.counters.size).toBe(0)
  })
})

async function createAppWithGemini(state: Fakes, gemini: GeminiClientService) {
  return createApp({
    ...state,
    gemini: gemini as unknown as Fakes["gemini"],
  })
}

describe("GeminiClientService gửi lại khi quá tải", () => {
  function clientWith(...outcomes: Array<ApiError | { text: string }>) {
    const service = new GeminiClientService(
      new ConfigService({ GEMINI_API_KEY: "test" })
    )
    service.retryDelaysMs = [0, 0]
    const calls = { count: 0 }
    const generateContent = () => {
      calls.count++
      const next = outcomes.shift()!
      return next instanceof ApiError
        ? Promise.reject(next)
        : Promise.resolve({ ...next, candidates: [], functionCalls: [] })
    }
    Object.assign(service, { client: { models: { generateContent } } })
    return { service, calls }
  }
  const input = { system: "s", contents: [], tools: [] }
  const busy = () => new ApiError({ message: "high demand", status: 503 })

  it("503 thì gửi lại và trả kết quả lần sau", async () => {
    const { service, calls } = clientWith(busy(), { text: "Chào" })
    await expect(service.generate(input)).resolves.toMatchObject({
      text: "Chào",
    })
    expect(calls.count).toBe(2)
  })

  it("hết lượt gửi lại hoặc lỗi 429 thì trả 503 CHATBOT_UNAVAILABLE", async () => {
    const overloaded = clientWith(busy(), busy(), busy())
    await expect(overloaded.service.generate(input)).rejects.toMatchObject({
      response: { code: "CHATBOT_UNAVAILABLE" },
    })
    expect(overloaded.calls.count).toBe(3)

    const quota = clientWith(new ApiError({ message: "quota", status: 429 }))
    await expect(quota.service.generate(input)).rejects.toMatchObject({
      response: { code: "CHATBOT_UNAVAILABLE" },
    })
    expect(quota.calls.count).toBe(1)
  })
})

describe("tri thức chatbot", () => {
  it("đoạn sản phẩm không chứa giá/tồn, có danh mục và thông số", () => {
    const chunk = productChunk({
      idSanPham: 7n,
      tenSanPham: "  Ghế   ăn gỗ ",
      moTa: "Ghế ăn\n\ngỗ sồi " + "a".repeat(800),
      phanLoai: null,
      details: {
        specifications: [
          { name: "Chất liệu", value: "Gỗ sồi" },
          { name: 1, value: "bỏ qua" },
        ],
      },
      categoryPath: ["Phòng ăn", "Ghế ăn"],
      storeName: "Anhà",
      province: "Hà Nội",
      variants: ["Nâu", "Trắng"],
    })
    expect(chunk).toMatchObject({
      key: "product:7",
      kind: "SanPham",
      productId: 7n,
      title: "Ghế ăn gỗ",
    })
    expect(chunk.text).toContain("Danh mục: Phòng ăn > Ghế ăn")
    expect(chunk.text).toContain("Thông số: Chất liệu: Gỗ sồi")
    expect(chunk.text).toContain("Lựa chọn: Nâu; Trắng")
    expect(chunk.text).not.toMatch(/Giá|tồn/)
    expect(chunk.text.split("Mô tả: ")[1]!.length).toBeLessThanOrEqual(700)
    expect(documentInput(chunk)).toMatch(/^passage: Ghế ăn gỗ\nDanh mục: /)
  })

  it("E5: tiền tố passage/query; mean pooling theo số token thật", () => {
    expect(queryInput("ghế")).toBe("query: ghế")
    // 2 câu × độ dài 2 × 2 chiều; câu thứ hai chỉ có 1 token thật.
    const data = [3, 0, 0, 4, 0, 2, 9, 9]
    const [first, second] = meanPool(data, 2, 2, [2, 1])
    expect(first![0]).toBeCloseTo(0.6)
    expect(first![1]).toBeCloseTo(0.8)
    expect(second).toEqual([0, 1])
  })

  it("chuẩn hóa vector và so cosine", () => {
    const a = normalize([3, 4])
    expect(a[0]).toBeCloseTo(0.6)
    expect(similarity(a, normalize([3, 4]))).toBeCloseTo(1)
    expect(similarity(normalize([1, 0]), normalize([0, 1]))).toBeCloseTo(0)
    expect(normalize([0, 0])).toEqual([0, 0])
  })

  it("chỉ trả thẻ sản phẩm có mã trong câu trả lời, theo thứ tự", () => {
    const cards = [card("SPSOFA1"), card("SPBAN2")]
    expect(
      mentionedProducts("Xem [SPBAN2] rồi [SPSOFA1]", cards).map((c) => c.code)
    ).toEqual(["SPBAN2", "SPSOFA1"])
    expect(mentionedProducts("Không có", cards)).toEqual([])
  })
})

describe("ChatbotIndexService", () => {
  // Vector đủ số chiều của model; vector sai số chiều (model cũ) bị bỏ qua.
  const full = (...values: number[]) => [
    ...values,
    ...new Array<number>(EMBEDDING_DIMENSIONS - values.length).fill(0),
  ]

  it("lọc ngưỡng, giới hạn theo loại và cache 5 phút", async () => {
    let reads = 0
    const rows = [
      {
        khoa: "product:1",
        loai: "SanPham",
        idSanPham: 1n,
        noiDung: "A",
        vector: full(1, 0),
      },
      {
        khoa: "product:2",
        loai: "SanPham",
        idSanPham: 2n,
        noiDung: "B",
        vector: full(0.8, 0.6),
      },
      {
        khoa: "product:3",
        loai: "SanPham",
        idSanPham: 3n,
        noiDung: "C",
        vector: full(0, 1),
      },
      {
        khoa: "policy:x",
        loai: "ChinhSach",
        idSanPham: null,
        noiDung: "P",
        vector: full(0.8, 0.6),
      },
      {
        khoa: "product:old",
        loai: "SanPham",
        idSanPham: 4n,
        noiDung: "D",
        vector: [1, 0],
      },
    ]
    const db = {
      kienThucChatbot: {
        findMany: async () => {
          reads++
          return rows
        },
      },
    }
    const index = new ChatbotIndexService(db as unknown as PrismaService)
    const query = { vector: full(1, 0), text: "" }
    const found = await index.search(query, { SanPham: 1, ChinhSach: 3 }, 1000)
    expect(found.map((match) => match.key)).toEqual(["product:1", "policy:x"])
    expect(found[0]!.vectorScore).toBeCloseTo(1)
    await index.search(query, { SanPham: 5, ChinhSach: 0 }, 2000)
    expect(reads).toBe(1)
    const after = await index.search(
      query,
      { SanPham: 5, ChinhSach: 0 },
      1000 + 5 * 60_000
    )
    expect(reads).toBe(2)
    // product:3 vuông góc với câu hỏi: dưới ngưỡng.
    expect(after.map((match) => match.key)).toEqual(["product:1", "product:2"])
  })
})

describe("truy xuất lai", () => {
  const entry = (key: string, text: string, vector: number[]) => ({
    key,
    kind: (key.startsWith("policy") ? "ChinhSach" : "SanPham") as
      | "ChinhSach"
      | "SanPham",
    productId: key.startsWith("policy") ? null : 1n,
    text,
    vector: Float32Array.from(vector),
  })
  const entries = [
    entry("product:a", "Bàn ăn gỗ sồi 6 ghế", [1, 0]),
    entry("product:b", "Sofa vải xám ba chỗ", [0.9, 0.44]),
    entry("product:c", "Kệ sách mã KS-205", [0, 1]),
    entry("policy:x", "Trả hàng và hoàn tiền trong 7 ngày", [0.8, 0.6]),
  ]
  const index = buildKeywordIndex(entries.map((item) => item.text))

  it("tách âm tiết bỏ dấu, bỏ từ chức năng, thêm cặp âm tiết", () => {
    expect(tokenize("Mình cần BÀN ĂN gỗ")).toEqual([
      "can",
      "ban",
      "an",
      "go",
      "can_ban",
      "ban_an",
      "an_go",
    ])
  })

  it("BM25 ưu tiên đoạn chứa từ hiếm, 0 khi không chung từ", () => {
    const scores = keywordScores(index, "kệ sách KS-205")
    expect(scores[2]).toBeGreaterThan(0)
    expect(scores[0]).toBe(0)
  })

  it("hybrid giữ đoạn chỉ từ khóa tìm thấy, vector thì bỏ; cắt theo loại", () => {
    const query = { vector: [1, 0], text: "mã KS-205" }
    const limits = { SanPham: 3, ChinhSach: 1 }
    const vector = rank(entries, index, query, limits, "vector")
    expect(vector.map((match) => match.key)).toEqual([
      "product:a",
      "product:b",
      "policy:x",
    ])
    const hybrid = rank(entries, index, query, limits, "hybrid")
    expect(hybrid.map((match) => match.key)).toContain("product:c")
    expect(hybrid.find((match) => match.key === "product:c")).toMatchObject({
      vectorScore: 0,
    })
    const keyword = rank(entries, index, query, limits, "keyword")
    expect(keyword.map((match) => match.key)).toEqual(["product:c"])
    expect(
      rank(entries, index, query, { SanPham: 1, ChinhSach: 0 }, "hybrid")
    ).toHaveLength(1)
    const noVector = rank(entries, index, { ...query, vector: null }, limits)
    expect(noVector.map((match) => match.key)).toEqual(["product:c"])
  })

  it("làm sạch câu viết lại và dự phòng ghép câu trước", () => {
    expect(cleanRewrite('  "Sofa vải xám màu khác"\nGiải thích', "q")).toBe(
      "Sofa vải xám màu khác"
    )
    expect(cleanRewrite("", "câu gốc")).toBe("câu gốc")
    expect(cleanRewrite("x".repeat(501), "câu gốc")).toBe("câu gốc")
    expect(fallbackQuery([], "Chào")).toBe("Chào")
    expect(
      fallbackQuery(
        [
          { role: "user", text: "Sofa xám" },
          { role: "model", text: "Có" },
        ],
        "giá?"
      )
    ).toBe("Sofa xám giá?")
  })

  it("khớp danh mục: trùng hẳn trước, rồi tên dài nhất chứa nhau", () => {
    const categories = ["Ghế", "Ghế văn phòng", "Phòng ngủ"].map((name, i) => ({
      id: String(i),
      name,
      normalized: name
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d"),
    }))
    expect(matchCategory(categories, "GHẾ")?.name).toBe("Ghế")
    expect(matchCategory(categories, "ghế văn phòng xoay")?.name).toBe(
      "Ghế văn phòng"
    )
    expect(matchCategory(categories, "bếp")).toBeNull()
    expect(matchCategory(categories, "  ")).toBeNull()
  })
})

describe("syncKnowledge", () => {
  it("chỉ nạp quy định đã duyệt, khóa quy định không trùng", () => {
    const keys = PLATFORM_POLICIES.map((policy) => policy.key)
    expect(new Set(keys).size).toBe(keys.length)
    expect(POLICIES.every((policy) => policy.reviewed)).toBe(true)
    expect(PLATFORM_POLICIES.length).toBeGreaterThan(POLICIES.length)
    // Ví bắt buộc mã PIN khi thanh toán (R-27).
    expect(
      POLICIES.find((policy) => policy.key === "thanh-toan")?.text
    ).toMatch(/đã đặt mã PIN/)
  })

  it("chỉ embedding đoạn mới hoặc đổi nội dung và xóa đoạn cũ", async () => {
    const policy = POLICIES[0]!
    const unchangedPolicy = {
      khoa: "policy:" + policy.key,
      bam: chunkHash({ title: policy.title, text: policy.text }),
    }
    const stored = [
      unchangedPolicy,
      { khoa: "product:1", bam: "cu" },
      { khoa: "product:99", bam: "da-an" },
    ]
    const upserts: { where: { khoa: string }; create: { vector: number[] } }[] =
      []
    const deleted: unknown[] = []
    const db = {
      sanPham: {
        findMany: async () => [
          {
            idSanPham: 1n,
            idDanhMuc: 20n,
            tenSanPham: "Sofa",
            moTa: "Êm",
            phanLoai: null,
            details: {},
            cuaHang: { tenShop: "Anhà", tinh: "Hà Nội" },
            danhSachBienThe: [{ tenBienThe: "Xám" }],
          },
        ],
      },
      danhMuc: {
        findMany: async () => [
          { idDanhMuc: 10n, idDanhMucCha: null, tenDanhMuc: "Phòng khách" },
          { idDanhMuc: 20n, idDanhMucCha: 10n, tenDanhMuc: "Sofa" },
        ],
      },
      kienThucChatbot: {
        findMany: async () => stored,
        upsert: (args: (typeof upserts)[number]) => {
          upserts.push(args)
          return args
        },
        deleteMany: async (args: unknown) => {
          deleted.push(args)
        },
      },
      $transaction: async (work: unknown[]) => work,
    }
    const batches: string[][] = []
    const result = await syncKnowledge(
      db as unknown as PrismaClient,
      async (texts) => {
        batches.push(texts)
        return texts.map(() => [1, 0])
      }
    )
    expect(result).toEqual({
      total: POLICIES.length + 1,
      embedded: POLICIES.length,
      unchanged: 1,
      removed: 1,
    })
    expect(batches.flat()).toHaveLength(POLICIES.length)
    const product = upserts.find((row) => row.where.khoa === "product:1")
    expect(product).toBeDefined()
    expect(batches.flat()).toContain(
      "passage: Sofa\nDanh mục: Phòng khách > Sofa\nGian hàng: Anhà (Hà Nội)\nLựa chọn: Xám\nMô tả: Êm"
    )
    expect(deleted).toEqual([{ where: { khoa: { in: ["product:99"] } } }])
  })
})
