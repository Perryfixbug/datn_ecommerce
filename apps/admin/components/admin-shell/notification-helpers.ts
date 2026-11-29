// Nhóm thông báo theo "Hôm nay" và "Trước đó" dựa trên ngày địa phương.
export function groupByDay<T extends { sentAt: string }>(
  items: T[],
  now: Date
): { today: T[]; earlier: T[] } {
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime()
  const today: T[] = []
  const earlier: T[] = []
  for (const item of items) {
    if (new Date(item.sentAt).getTime() >= startOfToday) today.push(item)
    else earlier.push(item)
  }
  return { today, earlier }
}

// `type` là chuỗi tự do từ backend (HeThong, TranhChap, ...); loại chưa biết
// dùng biểu tượng chuông mặc định.
export type NotificationIconKey = "case" | "report" | "store" | "bell"

const TYPE_ICONS: Record<string, NotificationIconKey> = {
  TranhChap: "case",
  KhieuNai: "case",
  BaoCao: "report",
  GianHang: "store",
}

export function notificationIconKey(type: string): NotificationIconKey {
  return TYPE_ICONS[type] ?? "bell"
}
