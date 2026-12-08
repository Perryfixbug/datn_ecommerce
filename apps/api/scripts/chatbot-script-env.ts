// Môi trường chung cho script chatbot (index, đánh giá): đọc apps/api/.env, tạo
// Prisma và Gemini, embedding có thử lại khi gói miễn phí báo 429.
import { existsSync } from "node:fs"
import { loadEnvFile } from "node:process"
import { fileURLToPath } from "node:url"
import { ApiError, GoogleGenAI } from "@google/genai"
import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "../generated/prisma/client.js"
import {
  EMBEDDING_DIMENSIONS,
  EMBEDDING_MODEL,
  normalize,
} from "../src/modules/chatbot/chatbot-knowledge.js"
import { embeddingContents } from "../src/modules/chatbot/gemini-client.service.js"

export function chatbotScriptEnv() {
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
  return { db, ai, embed: (texts: string[]) => embedWithRetry(ai, texts) }
}

export const sleep = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms))

/** Gói miễn phí giới hạn số lần gọi mỗi phút: gặp 429 thì chờ rồi thử lại. */
export async function withRetry<T>(run: () => Promise<T>) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run()
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 429 || attempt >= 6)
        throw error
      console.log(`Gemini báo quá giới hạn, chờ ${attempt * 20} giây…`)
      await sleep(attempt * 20_000)
    }
  }
}

async function embedWithRetry(ai: GoogleGenAI, texts: string[]) {
  return withRetry(async () => {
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
  })
}
