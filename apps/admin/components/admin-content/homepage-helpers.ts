// Logic thuần cho màn hình cấu hình trang chủ: trạng thái lịch hiển thị,
// thứ tự, so sánh bản nháp với bản công khai và chuyển đổi thời gian form.
import type { HomepageGetHomepageQueryResult } from "@shared/api-client/admin"

export type HomepageConfig = HomepageGetHomepageQueryResult
export type HomepageItem = HomepageConfig["draft"]["items"][number]
export type HomepageItemKind = HomepageItem["kind"]
export type HomepageItemStatus = "off" | "scheduled" | "expired" | "running"

type Schedule = Pick<HomepageItem, "enabled" | "startsAt" | "endsAt">

export function getItemStatus(
  item: Schedule,
  now: number = Date.now()
): HomepageItemStatus {
  if (!item.enabled) return "off"
  if (item.startsAt && now < Date.parse(item.startsAt)) return "scheduled"
  if (item.endsAt && now >= Date.parse(item.endsAt)) return "expired"
  return "running"
}

export function groupItemsByKind(items: readonly HomepageItem[]) {
  const groups: Record<HomepageItemKind, HomepageItem[]> = {
    banner: [],
    ad: [],
    "category-section": [],
  }
  for (const item of items) groups[item.kind].push(item)
  return groups
}

/** Đổi chỗ một id lên/xuống; trả về mảng mới, giữ nguyên nếu vượt biên. */
export function moveId(ids: readonly string[], index: number, delta: -1 | 1) {
  const target = index + delta
  if (index < 0 || index >= ids.length || target < 0 || target >= ids.length)
    return [...ids]
  const next = [...ids]
  const [moved] = next.splice(index, 1)
  next.splice(target, 0, moved!)
  return next
}

function itemSignature(item: HomepageItem) {
  return JSON.stringify([
    item.kind,
    item.title,
    item.imageUrl,
    item.targetUrl,
    item.categoryIds,
    item.enabled,
    item.startsAt,
    item.endsAt,
  ])
}

/**
 * Đếm số thay đổi của bản nháp so với bản công khai: thành phần thêm, xóa,
 * sửa; nếu chỉ đổi thứ tự thì tính là một thay đổi.
 */
export function countDraftChanges(
  draft: HomepageConfig["draft"],
  published: HomepageConfig["published"]
) {
  if (!published) return draft.items.length
  const before = new Map(
    published.items.map((item) => [item.itemId, itemSignature(item)])
  )
  const draftIds = new Set(draft.items.map((item) => item.itemId))
  let changes = 0
  for (const item of draft.items) {
    const previous = before.get(item.itemId)
    if (previous === undefined || previous !== itemSignature(item)) changes++
  }
  for (const item of published.items) if (!draftIds.has(item.itemId)) changes++
  if (changes === 0) {
    const order = draft.items.map((item) => item.itemId).join(",")
    const publishedOrder = published.items.map((item) => item.itemId).join(",")
    if (order !== publishedOrder) changes = 1
  }
  return changes
}

function pad(value: number) {
  return String(value).padStart(2, "0")
}

/** ISO → giá trị `datetime-local` theo giờ máy người dùng. */
export function toLocalInput(iso: string | null) {
  if (!iso) return ""
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** Giá trị `datetime-local` → ISO UTC; chuỗi rỗng hoặc sai định dạng → null. */
export function fromLocalInput(value: string) {
  if (!value.trim()) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

/** Lịch hợp lệ khi thiếu một đầu hoặc kết thúc sau bắt đầu. */
export function isScheduleOrdered(startsAt: string, endsAt: string) {
  const start = fromLocalInput(startsAt)
  const end = fromLocalInput(endsAt)
  if (!start || !end) return true
  return Date.parse(start) < Date.parse(end)
}
