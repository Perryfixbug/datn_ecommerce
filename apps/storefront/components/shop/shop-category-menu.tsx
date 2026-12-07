"use client"

import { usePublicCategoriesListPublicCategories } from "@shared/api-client/shop"
import {
  anhaMenuItemActiveClass,
  anhaMenuItemClass as itemClass,
  anhaMenuPanelClass,
} from "@shared/ui/lib/anha-menu"
import { cn } from "@shared/ui/lib/utils"
import { ChevronDown, ChevronRight } from "lucide-react"
import { useTranslations } from "next-intl"
import { useMemo, useState } from "react"
import { Link } from "@/i18n/navigation"
import { categoryTree } from "./category-tree"
import { loadFailureOf } from "./shop-helpers"
import { categoryQuery } from "./shop-search-params"
import { useDismissable } from "./use-dismissable"

/**
 * Menu thả xuống "Danh mục sản phẩm" theo khung Figma menu-tha-xuong. Danh
 * mục sàn lấy từ `GET /categories` khi mở menu lần đầu. Hai cột: cột trái là
 * phòng (danh mục cha), rê chuột hoặc bấm một phòng thì cột phải hiện các loại
 * sản phẩm của phòng đó, để cha và con không lẫn trong cùng một danh sách.
 */
export function ShopCategoryMenu() {
  const t = useTranslations("shop")
  const { open, setOpen, ref } = useDismissable<HTMLDivElement>()
  const categories = usePublicCategoriesListPublicCategories({
    query: { enabled: open, staleTime: 5 * 60_000, retry: false },
  })
  const tree = useMemo(
    () => categoryTree(categories.data?.items ?? []),
    [categories.data]
  )
  const [activeId, setActiveId] = useState<string | null>(null)
  const active =
    tree.roots.find((root) => root.categoryId === activeId) ?? tree.roots[0]
  const searchHref = (categoryId: string) => ({
    pathname: "/search",
    query: categoryQuery(tree.slugOf(categoryId)),
  })
  const close = () => setOpen(false)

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
            "absolute top-[calc(100%+0.75rem)] left-0 z-30 w-[min(600px,calc(100vw-2rem))]"
          )}
        >
          <Link
            href="/search"
            onClick={close}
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
          {active && (
            <div className="mt-1 grid max-h-[65vh] grid-cols-[minmax(0,13rem)_minmax(0,1fr)] gap-2 border-t border-[#ddd5cb] pt-2">
              <ul className="grid content-start gap-0.5 overflow-y-auto border-r border-[#ddd5cb] pr-2">
                {tree.roots.map((root) => {
                  const current = root.categoryId === active.categoryId
                  return (
                    <li key={root.categoryId}>
                      <button
                        type="button"
                        aria-expanded={current}
                        onMouseEnter={() => setActiveId(root.categoryId)}
                        onFocus={() => setActiveId(root.categoryId)}
                        onClick={() => setActiveId(root.categoryId)}
                        className={cn(
                          itemClass,
                          "justify-between gap-2",
                          current && anhaMenuItemActiveClass
                        )}
                      >
                        {root.name}
                        <ChevronRight aria-hidden className="size-4 shrink-0" />
                      </button>
                    </li>
                  )
                })}
              </ul>
              <div className="grid content-start gap-0.5 overflow-y-auto">
                <Link
                  href={searchHref(active.categoryId)}
                  onClick={close}
                  className={cn(itemClass, "font-semibold")}
                >
                  {t("header.allInCategory", { name: active.name })}
                </Link>
                {tree.childrenOf(active.categoryId).map((child) => (
                  <Link
                    key={child.categoryId}
                    href={searchHref(child.categoryId)}
                    onClick={close}
                    className={itemClass}
                  >
                    {child.name}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
