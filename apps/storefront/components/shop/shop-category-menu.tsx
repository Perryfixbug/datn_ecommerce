"use client"

import { usePublicCategoriesListPublicCategories } from "@shared/api-client/shop"
import {
  anhaMenuItemClass as itemClass,
  anhaMenuPanelClass,
} from "@shared/ui/lib/anha-menu"
import { categorySlugIndex } from "@shared/ui/lib/public-refs"
import { cn } from "@shared/ui/lib/utils"
import { ChevronDown } from "lucide-react"
import { useTranslations } from "next-intl"
import { useMemo } from "react"
import { Link } from "@/i18n/navigation"
import { loadFailureOf } from "./shop-helpers"
import { categoryQuery } from "./shop-search-params"
import { useDismissable } from "./use-dismissable"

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
  const slugs = useMemo(
    () => categorySlugIndex(categories.data?.items ?? []).slugById,
    [categories.data]
  )
  const searchHref = (categoryId: string) => ({
    pathname: "/search",
    query: categoryQuery(slugs.get(categoryId)),
  })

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
        <div
          className={cn(
            anhaMenuPanelClass,
            "absolute top-[calc(100%+0.75rem)] left-0 z-30 grid max-h-[70vh] w-[280px] gap-0.5 overflow-y-auto"
          )}
        >
          <Link
            href="/search"
            onClick={() => setOpen(false)}
            className={cn(itemClass, "font-semibold")}
          >
            {t("header.allProducts")}
          </Link>
          {categories.isPending && (
            <p role="status" className="px-3.5 py-2.5 text-sm text-[#6b6863]">
              {t("state.loading")}
            </p>
          )}
          {categories.isError && (
            <p role="alert" className="px-3.5 py-2.5 text-sm text-[#6b6863]">
              {loadFailureOf(categories.error) === "unavailable"
                ? t("state.unavailable")
                : t("state.error")}
            </p>
          )}
          {roots.map((root) => (
            <div key={root.categoryId}>
              <Link
                href={searchHref(root.categoryId)}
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
                    href={searchHref(child.categoryId)}
                    onClick={() => setOpen(false)}
                    className={cn(itemClass, "min-h-9 pl-7 text-[13px]")}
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
