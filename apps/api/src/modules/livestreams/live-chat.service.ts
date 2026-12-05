import { Injectable, type MessageEvent } from "@nestjs/common"
import { Observable } from "rxjs"
import { RedisService } from "../../infrastructure/redis/redis.service.js"

/** Bình luận đẩy tới người xem; người bán còn thấy cờ `hidden`. */
export type ChatComment = {
  commentId: string
  authorName: string
  content: string
  createdAt: string
}

type ChatEvent =
  | { type: "comment"; comment: ChatComment }
  | { type: "hide"; commentId: string }
  | { type: "end" }

/** Số bình luận gần nhất gửi lại cho người mới mở trang xem. */
const RECENT_COMMENTS = 50
/** Bình luận tạm trong Redis tự hết hạn nếu phiên không được kết thúc đúng cách. */
const CHAT_TTL_SECONDS = 12 * 60 * 60
/** Gói giữ kết nối để proxy/tunnel không đóng luồng SSE khi không có bình luận. */
const HEARTBEAT_MS = 20_000

const recentKey = (id: bigint) => `live-chat:${id}:recent`
const hiddenKey = (id: bigint) => `live-chat:${id}:hidden`
const channel = (id: bigint) => `live-chat:${id}:events`

/**
 * Bình luận livestream không lưu database (R-26): Redis giữ tạm bình luận gần nhất và
 * danh sách bình luận bị ẩn của phiên đang phát; pub/sub đẩy sự kiện tới mọi tiến
 * trình API, từ đó tới trình duyệt qua SSE.
 */
@Injectable()
export class LiveChatService {
  constructor(private readonly redis: RedisService) {}

  async post(id: bigint, comment: ChatComment) {
    await this.redis.pushRecent(
      recentKey(id),
      JSON.stringify(comment),
      RECENT_COMMENTS,
      CHAT_TTL_SECONDS
    )
    await this.publish(id, { type: "comment", comment })
  }

  /** Ẩn bình luận: người xem gỡ khỏi màn hình; ẩn lại hoặc ID lạ không báo lỗi. */
  async hide(id: bigint, commentId: string) {
    await this.redis.addMember(hiddenKey(id), commentId, CHAT_TTL_SECONDS)
    await this.publish(id, { type: "hide", commentId })
  }

  /** Phiên kết thúc: báo người đang xem đóng khung bình luận và xóa dữ liệu tạm. */
  async end(id: bigint) {
    await this.publish(id, { type: "end" })
    await this.redis.remove(recentKey(id), hiddenKey(id))
  }

  /**
   * Luồng SSE của một phiên: gửi bình luận gần nhất rồi tới sự kiện mới. Người xem
   * (`withHidden` false) không nhận bình luận đã ẩn; người bán nhận kèm cờ `hidden`.
   * Đăng ký kênh trước khi đọc bình luận cũ nên không sót bình luận gửi trong lúc đó;
   * bình luận có thể lặp lại một lần và trình duyệt bỏ qua theo commentId.
   */
  stream(id: bigint, withHidden: boolean): Observable<MessageEvent> {
    return new Observable<MessageEvent>((subscriber) => {
      let closed = false
      let unsubscribe: (() => void) | null = null
      const send = (event: ChatEvent) => {
        if (closed) return
        if (event.type === "comment")
          subscriber.next({
            type: "comment",
            data: withHidden
              ? { ...event.comment, hidden: false }
              : event.comment,
          })
        else if (event.type === "hide")
          subscriber.next({
            type: "hide",
            data: { commentId: event.commentId },
          })
        else {
          subscriber.next({ type: "end", data: {} })
          subscriber.complete()
        }
      }
      const heartbeat = setInterval(() => {
        if (!closed) subscriber.next({ type: "ping", data: {} })
      }, HEARTBEAT_MS)

      void (async () => {
        unsubscribe = await this.redis.subscribe(channel(id), (message) => {
          const event = parseEvent(message)
          if (event) send(event)
        })
        if (closed) return unsubscribe()
        const [recent, hidden] = await Promise.all([
          this.redis.readRecent(recentKey(id)),
          this.redis.members(hiddenKey(id)),
        ])
        const hiddenIds = new Set(hidden)
        for (const raw of recent) {
          const comment = parseComment(raw)
          if (!comment || closed) continue
          const isHidden = hiddenIds.has(comment.commentId)
          if (isHidden && !withHidden) continue
          subscriber.next({
            type: "comment",
            data: withHidden ? { ...comment, hidden: isHidden } : comment,
          })
        }
      })().catch((error: unknown) => subscriber.error(error))

      return () => {
        closed = true
        clearInterval(heartbeat)
        unsubscribe?.()
      }
    })
  }

  /** Phiên đã kết thúc: luồng chỉ báo kết thúc rồi đóng. */
  ended(): Observable<MessageEvent> {
    return new Observable<MessageEvent>((subscriber) => {
      subscriber.next({ type: "end", data: {} })
      subscriber.complete()
    })
  }

  private publish(id: bigint, event: ChatEvent) {
    return this.redis.publish(channel(id), JSON.stringify(event))
  }
}

function parseComment(raw: string): ChatComment | null {
  try {
    const value = JSON.parse(raw) as Partial<ChatComment>
    return typeof value.commentId === "string" &&
      typeof value.authorName === "string" &&
      typeof value.content === "string" &&
      typeof value.createdAt === "string"
      ? (value as ChatComment)
      : null
  } catch {
    return null
  }
}

function parseEvent(raw: string): ChatEvent | null {
  try {
    const value = JSON.parse(raw) as ChatEvent
    if (value.type === "comment")
      return parseComment(JSON.stringify(value.comment)) ? value : null
    if (value.type === "hide")
      return typeof value.commentId === "string" ? value : null
    return value.type === "end" ? value : null
  } catch {
    return null
  }
}
