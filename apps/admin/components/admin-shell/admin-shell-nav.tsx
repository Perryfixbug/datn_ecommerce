"use client"

import {
  useCasesListAdminCases,
  useNotificationsListNotifications,
  useStoresListAdminStores,
} from "@shared/api-client/admin"
import { useTranslations } from "next-intl"

import { Link, usePathname } from "@/i18n/navigation"

import {
  formatBadgeCount,
  isNavItemActive,
  NAV_GROUPS,
  type NavBadgeSource,
} from "./nav-config"

/** Lấy số đếm cho badge từ các endpoint danh sách (chỉ cần trường total). */
function useNavBadges(): Record<NavBadgeSource, number | undefined> {
  const stores = useStoresListAdminStores({
    limit: 1,
    verificationStatus: "ChoDuyet",
  })
  const cases = useCasesListAdminCases({ limit: 1, status: "ChoXuLy" })
  const notifications = useNotificationsListNotifications({ limit: 1 })
  return {
    pendingStores: stores.data?.total,
    openCases: cases.data?.total,
    unreadNotifications: notifications.data?.unreadCount,
  }
}

export function AdminShellNav() {
  const t = useTranslations("adminShell.nav")
  const pathname = usePathname()
  const badges = useNavBadges()

  return (
    <nav aria-label={t("label")} className="anha-admin-nav">
      {NAV_GROUPS.map((group) => (
        <div key={group.key} role="group" aria-label={t(group.key)}>
          {group.key !== "overview" && <p>{t(group.key)}</p>}
          {group.items.map(({ key, href, icon: Icon, badge }) => {
            const active = isNavItemActive(pathname, href)
            const count = badge ? formatBadgeCount(badges[badge]) : null
            return (
              <Link
                key={key}
                href={href}
                aria-current={active ? "page" : undefined}
              >
                <Icon aria-hidden size={17} />
                <span className="flex-1">{t(key)}</span>
                {count && (
                  <span
                    className="anha-admin-nav-badge"
                    aria-label={t("badge", { count })}
                  >
                    {count}
                  </span>
                )}
              </Link>
            )
          })}
        </div>
      ))}
    </nav>
  )
}
