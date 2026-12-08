// Dựng hoặc cập nhật tri thức chatbot C-054: embedding sản phẩm đang công khai và
// chính sách sàn bằng gemini-embedding-2, lưu bảng KienThucChatbot. Chỉ gọi
// embedding cho đoạn mới hoặc đã đổi nội dung; xóa đoạn của sản phẩm không còn bán.
// Chạy lại sau khi import hoặc sửa nhiều sản phẩm. Cần DATABASE_URL và GEMINI_API_KEY.
import { existsSync } from "node:fs"
import { loadEnvFile } from "node:process"
import { fileURLToPath } from "node:url"
import { ApiError, GoogleGenAI } from "@google/genai"
import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "../generated/prisma/client.js"
import { syncKnowledge } from "../src/modules/chatbot/chatbot-indexer.js"
import {
  EMBEDDING_DIMENSIONS,
  EMBEDDING_MODEL,
  normalize,
} from "../src/modules/chatbot/chatbot-knowledge.js"
import { embeddingContents } from "../src/modules/chatbot/gemini-client.service.js"

const envPath = fileURLToPath(new URL("../.env", import.meta.url))
if (existsSync(envPath)) loadEnvFile(envPath)
const dbUrl = process.env.DATABASE_URL
if (!dbUrl) throw new Error("DATABASE_URL chưa được cấu hình")
const apiKey = process.env.GEMINI_API_KEY
if (!apiKey) throw new Error("GEMINI_API_KEY chưa được cấu hình")

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: dbUrl }),
})
const ai = new GoogleGenAI({ apiKey })
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Gói miễn phí giới hạn số lần gọi mỗi phút: gặp 429 thì chờ rồi thử lại. */
async function embed(texts: string[]) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await ai.models.embedContent({
        model: EMBEDDING_MODEL,
        contents: embeddingContents(texts),
        config: { outputDimensionality: EMBEDDING_DIMENSIONS },
      })
      const vectors = (response.embeddings ?? []).map((item) =>
        normalize(item.values ?? [])
      )
      if (vectors.length !== texts.length)
        throw new Error("Số embedding trả về không khớp số đoạn gửi đi")
      return vectors
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 429 || attempt >= 6)
        throw error
      console.log(`Gemini báo quá giới hạn, chờ ${attempt * 20} giây…`)
      await sleep(attempt * 20_000)
    }
  }
}

async function main() {
  const result = await syncKnowledge(db, embed, {
    pauseMs: 1_000,
    log: (line) => console.log(line),
  })
  console.log(
    `Xong: ${result.total} đoạn, embedding mới ${result.embedded}, giữ nguyên ${result.unchanged}, xóa ${result.removed}.`
  )
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
