import { describe, expect, it } from "vitest"

import {
  HISTORY_MAX,
  KEEP_MESSAGES,
  MESSAGE_MAX,
  TURN_TEXT_MAX,
  chatErrorKey,
  historyFor,
  parseStored,
  questionText,
  storageKey,
  type ChatMessage,
} from "@/components/chatbot/chatbot-helpers"

const message = (index: number, extra: Partial<ChatMessage> = {}) =>
  ({
    id: `m${index}`,
    role: index % 2 ? "model" : "user",
    text: `Tin ${index}`,
    products: [],
    ...extra,
  }) satisfies ChatMessage

describe("chatbot helpers", () => {
  it("giới hạn theo hợp đồng C-054", () => {
    expect([MESSAGE_MAX, HISTORY_MAX, TURN_TEXT_MAX]).toEqual([500, 10, 2000])
  })

  it("chuẩn hóa câu hỏi", () => {
    expect(questionText("  Sofa nào êm?  ")).toBe("Sofa nào êm?")
    expect(questionText("   ")).toBeNull()
    expect(questionText("a".repeat(MESSAGE_MAX))).toHaveLength(MESSAGE_MAX)
    expect(questionText("a".repeat(MESSAGE_MAX + 1))).toBeNull()
  })

  it("gửi tối đa 10 lượt gần nhất, bỏ lượt rỗng và cắt chữ dài", () => {
    const messages = Array.from({ length: 13 }, (_, index) => message(index))
    messages.push(message(13, { text: "   " }))
    messages.push(message(14, { text: "x".repeat(TURN_TEXT_MAX + 5) }))
    const history = historyFor(messages)
    expect(history).toHaveLength(HISTORY_MAX)
    expect(history[0]).toEqual({ role: "user", text: "Tin 4" })
    expect(history.at(-1)!.text).toHaveLength(TURN_TEXT_MAX)
  })

  it("đọc lại cuộc trò chuyện đã lưu an toàn", () => {
    const stored = Array.from({ length: KEEP_MESSAGES + 3 }, (_, index) =>
      message(index)
    )
    expect(parseStored(JSON.stringify(stored))).toHaveLength(KEEP_MESSAGES)
    expect(parseStored(null)).toEqual([])
    expect(parseStored("{hỏng")).toEqual([])
    expect(parseStored(JSON.stringify({ a: 1 }))).toEqual([])
    expect(parseStored(JSON.stringify([{ id: "1", role: "x" }]))).toEqual([])
    expect(storageKey("2")).toBe("anha-chatbot:2")
  })

  it("ánh xạ mã lỗi API sang thông báo", () => {
    expect(chatErrorKey("CHATBOT_RATE_LIMITED")).toBe("rateLimited")
    expect(chatErrorKey("CHATBOT_UNAVAILABLE")).toBe("unavailable")
    expect(chatErrorKey(undefined)).toBe("failed")
  })
})
