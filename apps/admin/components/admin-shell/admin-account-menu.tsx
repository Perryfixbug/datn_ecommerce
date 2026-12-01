"use client"

import { useNotificationsListNotifications } from "@shared/api-client/admin"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@shared/ui/components/dropdown-menu"
import { anhaMenuPanelClass } from "@shared/ui/lib/anha-menu"
import { cn } from "@shared/ui/lib/utils"
import { Bell, ChevronDown, LogOut } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { Link, useRouter } from "@/i18n/navigation"

import { adminMenuItemClass, adminMenuSeparatorClass } from "./menu-classes"
import { formatBadgeCount } from "./nav-config"

export function AdminAccountMenu({ name }: { name: string }) {
  const t = useTranslations("adminShell.account")
  const router = useRouter()
  const queryClient = useQueryClient()
  const [pending, setPending] = useState(false)
  // Chỉ cần unreadCount nên lấy trang nhỏ nhất; query key trùng với badge menu.
  const notifications = useNotificationsListNotifications({ limit: 1 })
  const unread = formatBadgeCount(notifications.data?.unreadCount)
  const initial = name.trim().charAt(0).toUpperCase() || "?"

  async function signOut() {
    setPending(true)
    try {
      const response = await fetch("/api/admin-session", { method: "DELETE" })
      if (!response.ok) throw new Error("logout failed")
      router.replace("/login")
      router.refresh()
      // Bỏ dữ liệu của phiên vừa đăng xuất để tài khoản sau không thấy lại.
      queryClient.clear()
    } catch {
      toast.error(t("logoutFailed"))
      setPending(false)
    }
  }

  return (
    <div className="flex items-center gap-5">
      <Link
        href="/notifications"
        aria-label={
          unread
            ? t("unreadNotifications", { count: unread })
            : t("notifications")
        }
        className="relative grid size-10 place-items-center rounded-full text-[#252821] hover:bg-[#f9f6f2]/70"
      >
        <Bell aria-hidden size={20} />
        {unread && (
          <span className="absolute top-0.5 right-0 grid min-w-[18px] place-items-center rounded-full bg-[#b42318] px-1 text-[10px] leading-[18px] font-semibold text-white">
            {unread}
          </span>
        )}
      </Link>
      <DropdownMenu>
        <DropdownMenuTrigger
          className="flex items-center gap-3 rounded-full py-1 pr-2 pl-1 text-left outline-none hover:bg-[#f9f6f2]/70 focus-visible:ring-2 focus-visible:ring-[#247456]"
          aria-label={t("menu")}
        >
          <span className="grid size-10 place-items-center rounded-full bg-[#e8f3ee] font-semibold text-[#247456]">
            {initial}
          </span>
          <span className="hidden leading-tight sm:block">
            <small className="block text-xs text-[#6b6863]">
              {t("greeting")}
            </small>
            <strong className="text-[15px] font-semibold">{name}</strong>
          </span>
          <ChevronDown aria-hidden size={14} className="text-[#6b6863]" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className={cn(anhaMenuPanelClass, "w-56 ring-0")}
        >
          <DropdownMenuLabel className="truncate px-3.5 py-1.5 text-xs text-[#6b6863]">
            {name}
          </DropdownMenuLabel>
          <DropdownMenuSeparator className={adminMenuSeparatorClass} />
          <DropdownMenuItem
            className={adminMenuItemClass}
            disabled={pending}
            onSelect={(event) => {
              event.preventDefault()
              void signOut()
            }}
          >
            <LogOut aria-hidden />
            {pending ? t("loggingOut") : t("logout")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
