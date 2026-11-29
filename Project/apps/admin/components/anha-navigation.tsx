"use client"

import {
  Bell,
  ChartNoAxesCombined,
  Flag,
  FolderTree,
  History,
  House,
  Image,
  Store,
  Users,
} from "lucide-react"
import { Link, usePathname, useRouter } from "@/i18n/navigation"
import { useState } from "react"

const groups = [
  { items: [{ label: "Tổng quan", href: "/dashboard", icon: House }] },
  {
    label: "Vận hành",
    items: [
      { label: "Gian hàng", href: "/stores", icon: Store },
      { label: "Tài khoản", href: "/accounts", icon: Users },
      { label: "Khiếu nại", href: "/cases", icon: Flag },
    ],
  },
  {
    label: "Nội dung",
    items: [
      { label: "Danh mục sàn", href: "/categories", icon: FolderTree },
      { label: "Trang chủ & Banner", href: "/homepage", icon: Image },
    ],
  },
  {
    label: "Giám sát",
    items: [
      { label: "Thống kê", href: "/analytics", icon: ChartNoAxesCombined },
      { label: "Lịch sử xử lý", href: "/case-history", icon: History },
      { label: "Thông báo", href: "/notifications", icon: Bell },
    ],
  },
]

export function AnhaNavigation() {
  const pathname = usePathname()
  return (
    <nav aria-label="Điều hướng nội bộ" className="anha-admin-nav">
      {groups.map((group) => (
        <div key={group.label ?? "overview"}>
          {group.label && <p>{group.label}</p>}
          {group.items.map(({ label, href, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? "page" : undefined}
            >
              <Icon aria-hidden size={17} />
              {label}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  )
}

export function AnhaAccount({ name }: { name: string }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)

  async function signOut() {
    setPending(true)
    setFailed(false)
    try {
      const response = await fetch("/api/admin-session", { method: "DELETE" })
      if (!response.ok) throw new Error("Logout failed")
      router.replace("/login")
      router.refresh()
    } catch {
      setFailed(true)
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex items-center gap-4">
      <Link href="/notifications" aria-label="Thông báo">
        <Bell size={19} />
      </Link>
      <span className="grid size-9 place-items-center rounded-full bg-[#dcebe2] font-semibold text-[#21664e]">
        {name.charAt(0)}
      </span>
      <span className="hidden sm:block">
        <small className="block text-[#655f57]">Xin chào,</small>
        <strong>{name}</strong>
      </span>
      <button
        className="anha-admin-button"
        disabled={pending}
        onClick={signOut}
      >
        Đăng xuất
      </button>
      {failed && <span role="alert">Không thể đăng xuất.</span>}
    </div>
  )
}
