import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import {
  ApiError,
  GoogleGenAI,
  type Content,
  type FunctionCall,
  type FunctionDeclaration,
} from "@google/genai"
import { CHAT_MODEL } from "./chatbot-knowledge.js"

/**
 * Giới hạn mỗi lần gọi Gemini. Một câu hỏi gọi tối đa 5 lần (viết lại câu hỏi
 * và 4 vòng công cụ), nên tổng vẫn dưới thời gian chờ 90 giây của widget.
 */
const GENERATE_TIMEOUT_MS = 15_000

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

/**
 * Bọc Gemini API (gói miễn phí) để sinh câu trả lời bằng gemini-3.5-flash-lite;
 * embedding chạy tại chỗ (EmbeddingService). Khóa đọc từ GEMINI_API_KEY; thiếu
 * khóa hoặc Gemini lỗi đều trả 503 CHATBOT_UNAVAILABLE.
 */
@Injectable()
export class GeminiClientService {
  private readonly logger = new Logger(GeminiClientService.name)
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
    const status = error instanceof ApiError ? ` ${error.status}` : ""
    this.logger.warn(
      `Gemini lỗi${status}: ${error instanceof Error ? error.message : String(error)}`
    )
    if (error instanceof ApiError && error.status === 429)
      unavailable("Chatbot đang quá tải, vui lòng thử lại sau ít phút")
    unavailable("Chatbot tạm thời không phản hồi, vui lòng thử lại sau")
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
          httpOptions: { timeout: GENERATE_TIMEOUT_MS },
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
