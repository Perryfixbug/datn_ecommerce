import { Injectable, ServiceUnavailableException } from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import {
  ApiError,
  GoogleGenAI,
  type Content,
  type FunctionCall,
  type FunctionDeclaration,
} from "@google/genai"
import {
  CHAT_MODEL,
  EMBEDDING_DIMENSIONS,
  EMBEDDING_MODEL,
  normalize,
} from "./chatbot-knowledge.js"

export type GenerateInput = {
  system: string
  contents: Content[]
  tools: FunctionDeclaration[]
  /** Mặc định 0.3; bước viết lại câu truy vấn dùng 0. */
  temperature?: number
  /** Mặc định 1024 token. */
  maxOutputTokens?: number
}

export type GenerateResult = {
  /** Nội dung model trả về, giữ nguyên (kể cả chữ ký suy luận) để gửi lại vòng sau. */
  content: Content | null
  text: string
  calls: FunctionCall[]
}

function unavailable(message: string): never {
  throw new ServiceUnavailableException({
    code: "CHATBOT_UNAVAILABLE",
    message,
  })
}

/** Mỗi chuỗi là một Content riêng để nhận một embedding riêng. */
export function embeddingContents(texts: string[]): Content[] {
  return texts.map((text) => ({ role: "user", parts: [{ text }] }))
}

/**
 * Bọc Gemini API (gói miễn phí): embedding gemini-embedding-2 768 chiều và sinh câu
 * trả lời bằng gemini-3.5-flash-lite. Khóa đọc từ GEMINI_API_KEY; thiếu khóa hoặc
 * Gemini lỗi đều trả 503 CHATBOT_UNAVAILABLE.
 */
@Injectable()
export class GeminiClientService {
  private client: GoogleGenAI | null = null

  constructor(private readonly config: ConfigService) {}

  /** Thiếu GEMINI_API_KEY thì trả 503 trước khi tính lượt hỏi. */
  assertConfigured() {
    const apiKey = this.config.get<string>("GEMINI_API_KEY")
    if (!apiKey) unavailable("Chatbot chưa được cấu hình")
    return apiKey
  }

  private ai() {
    this.client ??= new GoogleGenAI({ apiKey: this.assertConfigured() })
    return this.client
  }

  private failed(error: unknown): never {
    if (error instanceof ApiError && error.status === 429)
      unavailable("Chatbot đang quá tải, vui lòng thử lại sau ít phút")
    unavailable("Chatbot tạm thời không phản hồi, vui lòng thử lại sau")
  }

  async embed(texts: string[]): Promise<number[][]> {
    if (!texts.length) return []
    const response = await this.ai()
      .models.embedContent({
        model: EMBEDDING_MODEL,
        contents: embeddingContents(texts),
        config: { outputDimensionality: EMBEDDING_DIMENSIONS },
      })
      .catch((error: unknown) => this.failed(error))
    const vectors = (response.embeddings ?? []).map((item) =>
      normalize(item.values ?? [])
    )
    if (
      vectors.length !== texts.length ||
      vectors.some((vector) => vector.length !== EMBEDDING_DIMENSIONS)
    )
      unavailable("Chatbot tạm thời không phản hồi, vui lòng thử lại sau")
    return vectors
  }

  async generate(input: GenerateInput): Promise<GenerateResult> {
    const response = await this.ai()
      .models.generateContent({
        model: CHAT_MODEL,
        contents: input.contents,
        config: {
          systemInstruction: input.system,
          tools: input.tools.length
            ? [{ functionDeclarations: input.tools }]
            : undefined,
          temperature: input.temperature ?? 0.3,
          maxOutputTokens: input.maxOutputTokens ?? 1024,
        },
      })
      .catch((error: unknown) => this.failed(error))
    return {
      content: response.candidates?.[0]?.content ?? null,
      text: response.text ?? "",
      calls: response.functionCalls ?? [],
    }
  }
}
