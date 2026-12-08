// Môi trường chung cho script chatbot (index, đánh giá): đọc apps/api/.env, tạo
// Prisma và bộ embedding cục bộ. Gemini chỉ cần khi đánh giá có viết lại câu hỏi.
import { existsSync } from "node:fs"
import { loadEnvFile } from "node:process"
import { fileURLToPath } from "node:url"
import { ApiError, GoogleGenAI } from "@google/genai"
import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "../generated/prisma/client.js"
import { LocalEmbedder } from "../src/modules/chatbot/local-embedder.js"

export function chatbotScriptEnv() {
  const envPath = fileURLToPath(new URL("../.env", import.meta.url))
  if (existsSync(envPath)) loadEnvFile(envPath)
  const dbUrl = process.env.DATABASE_URL
  if (!dbUrl) throw new Error("DATABASE_URL chưa được cấu hình")
  const db = new PrismaClient({
    adapter: new PrismaPg({ connectionString: dbUrl }),
  })
  const embedder = new LocalEmbedder()
  let ai: GoogleGenAI | null = null
  const gemini = () => {
    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) throw new Error("GEMINI_API_KEY chưa được cấu hình")
    ai ??= new GoogleGenAI({ apiKey })
    return ai
  }
  return { db, gemini, embed: (texts: string[]) => embedder.embed(texts) }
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
