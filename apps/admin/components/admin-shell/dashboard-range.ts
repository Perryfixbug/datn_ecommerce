// Tính khoảng thời gian gửi lên các endpoint thống kê admin. API nhận
// `period=last7Days` hoặc cặp `from`/`to` (ISO, `to` không bao gồm và không
// được vượt quá thời điểm hiện tại của máy chủ).
export type DashboardPreset = "today" | "last7Days" | "last30Days" | "custom"

export type AnalyticsRange = {
  period?: "last7Days"
  from?: string
  to?: string
}

export type CustomRangeError = "missing" | "order"

const DAY_MS = 24 * 60 * 60 * 1000
// Lùi `to` vài giây để lệch đồng hồ nhỏ giữa trình duyệt và máy chủ không
// khiến API từ chối vì `to` nằm ở tương lai.
const CLOCK_SKEW_MS = 5_000

function safeEnd(now: Date) {
  return new Date(now.getTime() - CLOCK_SKEW_MS)
}

function startOfLocalDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function bounded(from: Date, to: Date): AnalyticsRange {
  const start = from < to ? from : new Date(to.getTime() - 60_000)
  return { from: start.toISOString(), to: to.toISOString() }
}

export function buildPresetRange(
  preset: Exclude<DashboardPreset, "custom">,
  now: Date
): AnalyticsRange {
  const end = safeEnd(now)
  switch (preset) {
    case "today":
      return bounded(startOfLocalDay(now), end)
    case "last7Days":
      return { period: "last7Days" }
    case "last30Days":
      return bounded(new Date(end.getTime() - 30 * DAY_MS), end)
  }
}

function parseLocalDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const [, year, month, day] = match
  const date = new Date(Number(year), Number(month) - 1, Number(day))
  return Number.isNaN(date.getTime()) ? null : date
}

/**
 * Khoảng tùy chọn theo ngày địa phương: từ 00:00 ngày bắt đầu tới hết ngày kết
 * thúc, kẹp lại ở thời điểm hiện tại nếu ngày kết thúc là hôm nay.
 */
export function buildCustomRange(
  fromDate: string,
  toDate: string,
  now: Date
): { range: AnalyticsRange } | { error: CustomRangeError } {
  const from = parseLocalDate(fromDate)
  const toDay = parseLocalDate(toDate)
  if (!from || !toDay) return { error: "missing" }
  const end = safeEnd(now)
  const nextDay = new Date(
    toDay.getFullYear(),
    toDay.getMonth(),
    toDay.getDate() + 1
  )
  const to = nextDay < end ? nextDay : end
  if (from >= to) return { error: "order" }
  return { range: { from: from.toISOString(), to: to.toISOString() } }
}

/** Tỷ lệ trong [0, 1]; null khi mẫu số bằng 0 để giao diện hiển thị "—". */
export function ratio(part: number, total: number): number | null {
  return total > 0 ? part / total : null
}

/** Chênh lệch giữa snapshot đầu và cuối kỳ của API tăng trưởng. */
export function growthDelta<T extends Record<K, number>, K extends keyof T>(
  points: T[],
  field: K
): number | null {
  if (points.length < 2) return null
  const first = points[0]
  const last = points[points.length - 1]
  if (!first || !last) return null
  return last[field] - first[field]
}

/** Ngày cuối hiển thị của kỳ: `to` không bao gồm nên lùi 1 ms. */
export function inclusiveEnd(to: string): Date {
  return new Date(new Date(to).getTime() - 1)
}
