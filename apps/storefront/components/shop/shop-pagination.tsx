import { ChevronLeft, ChevronRight } from "lucide-react"
import { useTranslations } from "next-intl"
import type { ReactNode } from "react"
import { Link } from "@/i18n/navigation"
import { pageItems } from "./shop-search-params"

const itemClass =
  "flex h-9 min-w-9 items-center justify-center rounded-sm border px-2 text-sm font-semibold"
const idleClass =
  "border-[#d8ccbe] bg-white text-[#252821] hover:border-[#247456] hover:text-[#247456]"
const activeClass = "border-[#247456] bg-[#247456] text-white"
const disabledClass = "border-[#e6ded3] bg-white text-[#c9c0b5]"

/**
 * Thanh phân trang theo số cho trang tìm kiếm: ba trang đầu, "…", hai trang
 * cuối (xem `pageItems`). Mỗi trang là một liên kết giữ nguyên bộ lọc hiện tại.
 */
export function ShopPagination({
  current,
  totalPages,
  query,
}: {
  current: number
  totalPages: number
  /** Query của bộ lọc hiện tại, chưa gồm `page`. */
  query: Record<string, string>
}) {
  const t = useTranslations("shop.search")
  if (totalPages <= 1) return null
  const href = (page: number) => ({
    pathname: "/search" as const,
    query: page > 1 ? { ...query, page: String(page) } : query,
  })
  const step = (page: number, label: string, icon: ReactNode) =>
    page >= 1 && page <= totalPages ? (
      <Link
        href={href(page)}
        aria-label={label}
        className={`${itemClass} ${idleClass}`}
      >
        {icon}
      </Link>
    ) : (
      <span aria-hidden className={`${itemClass} ${disabledClass}`}>
        {icon}
      </span>
    )

  return (
    <nav aria-label={t("pagination")} className="mt-8 flex justify-center">
      <ul className="flex flex-wrap items-center gap-1.5">
        <li>
          {step(
            current - 1,
            t("previousPage"),
            <ChevronLeft aria-hidden className="size-4" />
          )}
        </li>
        {pageItems(current, totalPages).map((item, index) => (
          <li key={item === "gap" ? `gap-${index}` : item}>
            {item === "gap" ? (
              <span aria-hidden className="px-1 text-sm text-[#6b6863]">
                …
              </span>
            ) : item === current ? (
              <span
                aria-current="page"
                className={`${itemClass} ${activeClass}`}
              >
                {item}
              </span>
            ) : (
              <Link
                href={href(item)}
                aria-label={t("pageNumber", { page: item })}
                className={`${itemClass} ${idleClass}`}
              >
                {item}
              </Link>
            )}
          </li>
        ))}
        <li>
          {step(
            current + 1,
            t("nextPage"),
            <ChevronRight aria-hidden className="size-4" />
          )}
        </li>
      </ul>
    </nav>
  )
}
