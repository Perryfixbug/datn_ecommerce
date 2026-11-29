"use client"

import { usePublicCategoriesListPublicCategories } from "@shared/api-client/shop"
import { ChevronDown } from "lucide-react"
import { useTranslations } from "next-intl"
import { Link } from "@/i18n/navigation"
import { loadFailureOf } from "./shop-helpers"
import { useDismissable } from "./use-dismissable"

const itemClass =
  "block rounded-md px-3 py-2.5 text-sm text-[#252821] hover:bg-[#f3efe9] focus-visible:bg-[#f3efe9] focus-visible:outline-none"

/**
 * Menu thả xuống "Danh mục sản phẩm" theo khung Figma menu-tha-xuong. Danh
 * mục sàn lấy từ `GET /categories` khi mở menu lần đầu.
 */
export function ShopCategoryMenu() {
  const t = useTranslations("shop")
  const { open, setOpen, ref } = useDismissable<HTMLDivElement>()
  const categories = usePublicCategoriesListPublicCategories({
    query: { enabled: open, staleTime: 5 * 60_000, retry: false },
  })
  const all = categories.data?.items ?? []
  const roots = all.filter((item) => item.parentId == null)

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((value) => !value)}
        className="flex items-center gap-1.5 text-sm whitespace-nowrap text-[#252821] hover:text-[#247456]"
      >
        {t("header.categories")}
        <ChevronDown
          aria-hidden
          className={`size-4 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div className="absolute top-[calc(100%+0.75rem)] left-0 z-30 grid max-h-[70vh] w-[280px] gap-0.5 overflow-y-auto rounded-lg border border-[#ddd5cb] bg-[#fbf8f3] p-2 shadow-[0_12px_32px_rgb(37_40_33/0.12)]">
          <Link
            href="/search"
            onClick={() => setOpen(false)}
            className={`${itemClass} font-semibold`}
          >
            {t("header.allProducts")}
          </Link>
          {categories.isPending && (
            <p role="status" className="px-3 py-2.5 text-sm text-[#6b6863]">
              {t("state.loading")}
            </p>
          )}
          {categories.isError && (
            <p role="alert" className="px-3 py-2.5 text-sm text-[#6b6863]">
              {loadFailureOf(categories.error) === "unavailable"
                ? t("state.unavailable")
                : t("state.error")}
            </p>
          )}
          {roots.map((root) => (
            <div key={root.categoryId}>
              <Link
                href={{
                  pathname: "/search",
                  query: { categoryId: root.categoryId },
                }}
                onClick={() => setOpen(false)}
                className={itemClass}
              >
                {root.name}
              </Link>
              {all
                .filter((item) => item.parentId === root.categoryId)
                .map((child) => (
                  <Link
                    key={child.categoryId}
                    href={{
                      pathname: "/search",
                      query: { categoryId: child.categoryId },
                    }}
                    onClick={() => setOpen(false)}
                    className={`${itemClass} pl-7 text-[13px] text-[#4a4741]`}
                  >
                    {child.name}
                  </Link>
                ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
