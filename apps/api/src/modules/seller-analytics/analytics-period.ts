import { BadRequestException } from "@nestjs/common"

// Kỳ thống kê người bán S-049 (R-22): today, last7Days, last30Days (mặc định) hoặc
// khoảng tùy chọn [from, to) tối đa 366 ngày; kỳ trước liền kề cùng độ dài.

export type PeriodQuery = {
  period?: "today" | "last7Days" | "last30Days"
  from?: string
  to?: string
}

export type Period = {
  from: Date
  to: Date
  previousFrom: Date
  previousTo: Date
}

const HOUR_MS = 3_600_000
const DAY_MS = 24 * HOUR_MS
const MAX_RANGE_MS = 366 * DAY_MS
const VIETNAM_OFFSET_MS = 7 * HOUR_MS

function invalid(message: string): never {
  throw new BadRequestException({ code: "VALIDATION_ERROR", message })
}

/** Ngày lịch Asia/Ho_Chi_Minh (UTC+7, không có giờ mùa hè) dạng YYYY-MM-DD. */
export function vietnamDate(at: Date) {
  return new Date(at.getTime() + VIETNAM_OFFSET_MS).toISOString().slice(0, 10)
}

/** Mốc 00:00 Asia/Ho_Chi_Minh của ngày chứa `at`. */
function vietnamDayStartOf(at: Date) {
  return new Date(`${vietnamDate(at)}T00:00:00+07:00`)
}

export function resolvePeriod(query: PeriodQuery, now: Date): Period {
  if (query.period && (query.from || query.to))
    invalid("Không kết hợp period với from/to")
  if (Boolean(query.from) !== Boolean(query.to))
    invalid("from và to phải đi cùng nhau")
  let from: Date
  let to: Date
  if (query.from && query.to) {
    from = new Date(query.from)
    to = new Date(query.to)
    if (from >= to) invalid("from phải trước to")
    if (to > now) invalid("to không được vượt thời điểm hiện tại")
    if (to.getTime() - from.getTime() > MAX_RANGE_MS)
      invalid("Khoảng thời gian tối đa 366 ngày")
  } else {
    to = now
    from =
      query.period === "today"
        ? vietnamDayStartOf(now)
        : new Date(
            now.getTime() - (query.period === "last7Days" ? 7 : 30) * DAY_MS
          )
  }
  const length = to.getTime() - from.getTime()
  return {
    from,
    to,
    previousFrom: new Date(from.getTime() - length),
    previousTo: from,
  }
}

/** Các ngày lịch Asia/Ho_Chi_Minh giao với [from, to), tăng dần. */
export function vietnamDays(from: Date, to: Date) {
  const days: string[] = []
  for (
    let start = vietnamDayStartOf(from);
    start < to;
    start = new Date(start.getTime() + DAY_MS)
  )
    days.push(vietnamDate(start))
  return days
}

export function periodRange(period: Period) {
  return {
    from: period.from.toISOString(),
    to: period.to.toISOString(),
    previousFrom: period.previousFrom.toISOString(),
    previousTo: period.previousTo.toISOString(),
  }
}
