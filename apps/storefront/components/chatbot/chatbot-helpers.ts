// Logic thuần của khung chatbot C-054: giới hạn theo hợp đồng, lịch sử gửi kèm,
// lưu tạm trong sessionStorage và ánh xạ mã lỗi. Không phụ thuộc React.

import * as shop from "@shared/api-contract/shop"

import type { ProductCard } from "@/components/shop/shop-types"

export const MESSAGE_MAX = shop.shopChatbotAskBodyMessageMax
export const HISTORY_MAX = shop.shopChatbotAskBodyHistoryMax
export const TURN_TEXT_MAX = shop.shopChatbotAskBodyHistoryItemTextMax
/** Số tin giữ trên màn hình (và trong sessionStorage). */
export const KEEP_MESSAGES = 40

export type ChatMessage = {
  id: string
  role: "user" | "model"
  text: string
  products: ProductCard[]
  /** Thời điểm gửi (ISO); tin lưu từ bản cũ có thể không có. */
  at?: string
}

/** Câu hỏi sau khi bỏ khoảng trắng hai đầu; rỗng hoặc quá dài trả null. */
export function questionText(value: string) {
  const text = value.trim()
  return text && text.length <= MESSAGE_MAX ? text : null
}

/** Tối đa 10 lượt gần nhất, mỗi lượt cắt còn 2000 ký tự, theo hợp đồng. */
export function historyFor(messages: readonly ChatMessage[]) {
  return messages
    .filter((message) => message.text.trim())
    .slice(-HISTORY_MAX)
    .map((message) => ({
      role: message.role,
      text: message.text.trim().slice(0, TURN_TEXT_MAX),
    }))
}

/** Khóa sessionStorage theo người dùng để tài khoản khác trên cùng máy không thấy. */
export function storageKey(userId: string) {
  return `anha-chatbot:${userId}`
}

function isMessage(value: unknown): value is ChatMessage {
  if (typeof value !== "object" || value === null) return false
  const message = value as Partial<ChatMessage>
  return (
    typeof message.id === "string" &&
    (message.role === "user" || message.role === "model") &&
    typeof message.text === "string" &&
    Array.isArray(message.products) &&
    (message.at === undefined || typeof message.at === "string")
  )
}

/** Đọc lại cuộc trò chuyện đã lưu; dữ liệu hỏng thì bắt đầu mới. */
export function parseStored(raw: string | null): ChatMessage[] {
  if (!raw) return []
  try {
    const value: unknown = JSON.parse(raw)
    return Array.isArray(value) && value.every(isMessage)
      ? value.slice(-KEEP_MESSAGES)
      : []
  } catch {
    return []
  }
}

export type ChatErrorKey = "rateLimited" | "unavailable" | "failed"

/** Khóa thông báo lỗi theo mã lỗi API. */
export function chatErrorKey(code: string | undefined): ChatErrorKey {
  if (code === "CHATBOT_RATE_LIMITED") return "rateLimited"
  if (code === "CHATBOT_UNAVAILABLE") return "unavailable"
  return "failed"
}
