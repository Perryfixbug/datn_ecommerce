// Helper thuần cho bình luận livestream, dùng chung storefront và kênh người bán.

/** Bình luận giữ lại tối đa trên màn hình xem/điều khiển livestream. */
export const MAX_VISIBLE_COMMENTS = 200

/**
 * Gộp trang bình luận mới (polling theo `after`) vào danh sách đang hiển thị:
 * bỏ bình luận đã có, giữ thứ tự cũ → mới và chỉ giữ `limit` bình luận cuối.
 */
export function mergeComments<T extends { commentId: string }>(
  current: readonly T[],
  incoming: readonly T[],
  limit = MAX_VISIBLE_COMMENTS
) {
  const seen = new Set(current.map((item) => item.commentId))
  const merged = [
    ...current,
    ...incoming.filter((item) => !seen.has(item.commentId)),
  ]
  return merged.slice(-limit)
}
