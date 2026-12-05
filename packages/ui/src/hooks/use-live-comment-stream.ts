"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import { mergeComments } from "../lib/live-comments"

// Nhận bình luận livestream qua Server-Sent Events (R-26), dùng chung storefront và
// kênh người bán. Bình luận không lưu database: máy chủ gửi lại bình luận gần nhất khi
// mở luồng rồi đẩy sự kiện comment, hide, end; ping chỉ để giữ kết nối.

export type StreamComment = {
  commentId: string
  authorName: string
  content: string
  createdAt: string
  /** Chỉ có trong luồng của người bán. */
  hidden?: boolean
}

export type CommentStreamStatus = "connecting" | "open" | "ended" | "error"

/** Số lần thử mở lại khi luồng bị đóng hẳn (ví dụ phiên đăng nhập hết hạn). */
export const STREAM_RETRIES = 3
const RETRY_DELAY_MS = 3000

/**
 * Áp một sự kiện vào danh sách đang hiển thị. Người xem bỏ hẳn bình luận bị ẩn; người
 * bán (`keepHidden`) giữ lại và đánh dấu `hidden`.
 */
export function applyCommentEvent<T extends StreamComment>(
  comments: readonly T[],
  type: string,
  data: unknown,
  keepHidden: boolean
): T[] {
  if (type === "comment" && isComment(data)) {
    const incoming = data as T
    const index = comments.findIndex(
      (item) => item.commentId === incoming.commentId
    )
    // Mở lại luồng gửi lại bình luận cũ: cập nhật cờ ẩn, không thêm trùng.
    if (index >= 0) {
      if (!keepHidden || !incoming.hidden) return [...comments]
      return comments.map((item, at) =>
        at === index ? { ...item, hidden: true } : item
      )
    }
    return mergeComments(comments, [incoming])
  }
  if (type === "hide" && isHide(data)) {
    return keepHidden
      ? comments.map((item) =>
          item.commentId === data.commentId ? { ...item, hidden: true } : item
        )
      : comments.filter((item) => item.commentId !== data.commentId)
  }
  return [...comments]
}

function isComment(value: unknown): value is StreamComment {
  if (!value || typeof value !== "object") return false
  const item = value as Record<string, unknown>
  return (
    typeof item.commentId === "string" &&
    typeof item.authorName === "string" &&
    typeof item.content === "string" &&
    typeof item.createdAt === "string"
  )
}

function isHide(value: unknown): value is { commentId: string } {
  return (
    !!value &&
    typeof value === "object" &&
    typeof (value as Record<string, unknown>).commentId === "string"
  )
}

function parse(event: Event) {
  try {
    return JSON.parse((event as MessageEvent<string>).data) as unknown
  } catch {
    return null
  }
}

/**
 * Mở luồng SSE khi có `url` (null khi phiên không còn phát). Trình duyệt tự kết nối lại
 * khi rớt mạng; luồng bị đóng hẳn (lỗi HTTP) thì gọi `beforeRetry` (ví dụ làm mới
 * phiên đăng nhập) rồi thử lại tối đa STREAM_RETRIES lần.
 */
export function useLiveCommentStream<T extends StreamComment>(
  url: string | null,
  {
    keepHidden = false,
    beforeRetry,
  }: { keepHidden?: boolean; beforeRetry?: () => Promise<unknown> } = {}
) {
  const [comments, setComments] = useState<T[]>([])
  // Trạng thái gắn với URL: đổi phiên thì tự quay về "connecting".
  const [result, setResult] = useState<{
    url: string
    status: CommentStreamStatus
  }>()
  const [reconnect, setReconnect] = useState(0)
  const failures = useRef(0)

  useEffect(() => {
    if (!url || typeof EventSource === "undefined") return
    const source = new EventSource(url, { withCredentials: true })
    const setStatus = (status: CommentStreamStatus) =>
      setResult({ url, status })
    let retry: ReturnType<typeof setTimeout> | undefined
    const apply = (type: string) => (event: Event) =>
      setComments((prev) =>
        applyCommentEvent(prev, type, parse(event), keepHidden)
      )
    source.addEventListener("open", () => {
      failures.current = 0
      setStatus("open")
    })
    source.addEventListener("comment", apply("comment"))
    source.addEventListener("hide", apply("hide"))
    source.addEventListener("end", () => {
      source.close()
      setStatus("ended")
    })
    source.addEventListener("error", () => {
      if (source.readyState !== EventSource.CLOSED) {
        setStatus("connecting")
        return
      }
      if (failures.current >= STREAM_RETRIES) {
        setStatus("error")
        return
      }
      failures.current += 1
      setStatus("connecting")
      retry = setTimeout(() => {
        void Promise.resolve(beforeRetry?.())
          .catch(() => undefined)
          .finally(() => setReconnect((value) => value + 1))
      }, RETRY_DELAY_MS)
    })
    return () => {
      clearTimeout(retry)
      source.close()
    }
  }, [url, keepHidden, beforeRetry, reconnect])

  /** Thêm ngay bình luận vừa gửi, không chờ máy chủ đẩy lại. */
  const add = useCallback(
    (comment: T) => setComments((prev) => mergeComments(prev, [comment])),
    []
  )
  /** Đánh dấu ẩn ngay sau khi người bán bấm ẩn. */
  const markHidden = useCallback(
    (commentId: string) =>
      setComments((prev) =>
        applyCommentEvent(prev, "hide", { commentId }, keepHidden)
      ),
    [keepHidden]
  )

  const status: CommentStreamStatus = !url
    ? "ended"
    : result?.url === url
      ? result.status
      : "connecting"
  return { comments, status, add, markHidden }
}
