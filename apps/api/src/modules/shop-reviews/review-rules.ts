// Quy tắc thuần cho đánh giá (R-18, R-23), tách để kiểm thử không cần NestJS/DB.

const REVIEW_WINDOW_MS = 30 * 24 * 60 * 60 * 1000
// Hoàn hàng còn đang xử lý chặn đánh giá; DaHuy/TuChoi/HoanTat đã kết thúc.
const OPEN_RETURN = new Set([
  "ChoNguoiBan",
  "ChoGuiTra",
  "DangGuiTra",
  "DangTranhChap",
])

export type ReviewWindow = {
  canReview: boolean
  deadline: Date | null
  // Lý do không được đánh giá, dùng để chọn mã lỗi 409.
  blocked: "NOT_COMPLETED" | "EXPIRED" | "RETURN_IN_PROGRESS" | null
}

/** "Hoàn thành" của R-18 là trạng thái DaNhan; hạn = thời điểm nhận + 30 ngày. */
export function reviewWindow(
  order: {
    trangThaiDon: string
    thoiGianNhan: Date | null
    returnStatus: string | null
  },
  now: Date
): ReviewWindow {
  if (order.trangThaiDon !== "DaNhan" || !order.thoiGianNhan)
    return { canReview: false, deadline: null, blocked: "NOT_COMPLETED" }
  const deadline = new Date(order.thoiGianNhan.getTime() + REVIEW_WINDOW_MS)
  if (now.getTime() > deadline.getTime())
    return { canReview: false, deadline, blocked: "EXPIRED" }
  if (order.returnStatus && OPEN_RETURN.has(order.returnStatus))
    return { canReview: false, deadline, blocked: "RETURN_IN_PROGRESS" }
  return { canReview: true, deadline, blocked: null }
}

/** Che tên người đánh giá: giữ ký tự đầu và cuối, ví dụ "Nguyễn Văn An" → "N***n". */
export function maskName(name: string): string {
  const chars = Array.from(name.trim())
  if (chars.length === 0) return "***"
  if (chars.length === 1) return `${chars[0]}***`
  return `${chars[0]}***${chars.at(-1)}`
}

export type RatingCounts = Partial<Record<1 | 2 | 3 | 4 | 5, number>>

/** Thống kê sao; trung bình làm tròn một chữ số thập phân, null khi chưa có đánh giá. */
export function ratingSummary(counts: RatingCounts) {
  const breakdown = {
    one: counts[1] ?? 0,
    two: counts[2] ?? 0,
    three: counts[3] ?? 0,
    four: counts[4] ?? 0,
    five: counts[5] ?? 0,
  }
  const total =
    breakdown.one +
    breakdown.two +
    breakdown.three +
    breakdown.four +
    breakdown.five
  const sum =
    breakdown.one +
    breakdown.two * 2 +
    breakdown.three * 3 +
    breakdown.four * 4 +
    breakdown.five * 5
  return {
    average: total === 0 ? null : Math.round((sum / total) * 10) / 10,
    total,
    breakdown,
  }
}
