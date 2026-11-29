"use client"

import { Boxes, ClipboardList, Store, Wallet } from "lucide-react"
import { Link, usePathname } from "@/i18n/navigation"
import { useSearchParams } from "next/navigation"

const links = [
  { path: "/seller", label: "Cửa hàng của tôi", icon: Store },
  { path: "/seller/products", label: "Sản phẩm", icon: Boxes },
  { path: "/seller/orders", label: "Đơn hàng", icon: ClipboardList },
  { path: "/seller/wallet", label: "Ví Anhà", icon: Wallet },
]

export function SellerNavigation() {
  const current = usePathname()
  const storeId = useSearchParams().get("store") ?? undefined

  return (
    <nav
      aria-label="Kênh người bán"
      className="flex gap-2 overflow-x-auto border-r border-[#e8e0d5] bg-white p-4 md:block"
    >
      {links.map(({ path, label, icon: Icon }) => (
        <Link
          key={path}
          href={{ pathname: path, query: { store: storeId } }}
          aria-current={current === path ? "page" : undefined}
          className="flex shrink-0 items-center gap-3 rounded-md px-3 py-2 text-sm aria-[current=page]:bg-[#e3eee7] aria-[current=page]:font-semibold aria-[current=page]:text-[#21664e]"
        >
          <Icon size={17} aria-hidden />
          {label}
        </Link>
      ))}
    </nav>
  )
}
