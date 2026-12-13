import {
  Bell,
  ChartNoAxesCombined,
  Flag,
  FolderTree,
  History,
  House,
  Image,
  Store,
  Truck,
  Users,
  type LucideIcon,
} from "lucide-react"

// Nguồn số đếm cho badge trên menu; chỉ dùng số liệu lấy được từ API thật.
export type NavBadgeSource =
  | "pendingStores"
  | "openCases"
  | "unreadNotifications"

type NavItem = {
  key:
    | "dashboard"
    | "stores"
    | "accounts"
    | "cases"
    | "deliverySimulation"
    | "categories"
    | "homepage"
    | "analytics"
    | "caseHistory"
    | "notifications"
  href: string
  icon: LucideIcon
  badge?: NavBadgeSource
}

export type NavGroup = {
  key: "overview" | "groupOperations" | "groupContent" | "groupMonitoring"
  items: NavItem[]
}

export const NAV_GROUPS: NavGroup[] = [
  {
    key: "overview",
    items: [{ key: "dashboard", href: "/dashboard", icon: House }],
  },
  {
    key: "groupOperations",
    items: [
      { key: "stores", href: "/stores", icon: Store, badge: "pendingStores" },
      { key: "accounts", href: "/accounts", icon: Users },
      { key: "cases", href: "/cases", icon: Flag, badge: "openCases" },
      // Công cụ demo/QA; API trả 404 khi DELIVERY_SIMULATION_TOOLS chưa bật.
      {
        key: "deliverySimulation",
        href: "/delivery-simulation",
        icon: Truck,
      },
    ],
  },
  {
    key: "groupContent",
    items: [
      { key: "categories", href: "/categories", icon: FolderTree },
      { key: "homepage", href: "/homepage", icon: Image },
    ],
  },
  {
    key: "groupMonitoring",
    items: [
      { key: "analytics", href: "/analytics", icon: ChartNoAxesCombined },
      { key: "caseHistory", href: "/case-history", icon: History },
      {
        key: "notifications",
        href: "/notifications",
        icon: Bell,
        badge: "unreadNotifications",
      },
    ],
  },
]

/**
 * Mục menu được coi là đang mở khi đường dẫn trùng hoặc là trang con của nó
 * (ví dụ `/stores/12` thuộc "Gian hàng"). `/cases` không được khớp với
 * `/case-history` vì so theo ranh giới dấu `/`.
 */
export function isNavItemActive(pathname: string, href: string): boolean {
  const path = pathname.split(/[?#]/)[0]?.replace(/\/+$/, "") || "/"
  return path === href || path.startsWith(`${href}/`)
}

/** Định dạng số trên badge; trên 99 hiển thị "99+" để giữ badge gọn. */
export function formatBadgeCount(count: number | undefined): string | null {
  if (count === undefined || !Number.isFinite(count) || count <= 0) return null
  return count > 99 ? "99+" : String(Math.trunc(count))
}
