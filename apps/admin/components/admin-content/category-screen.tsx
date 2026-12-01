"use client"

import { ChevronDown, ChevronRight, Plus, Search } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useMemo, useState } from "react"
import { cn } from "@shared/ui/lib/utils"

import { CategoryEditor } from "./category-editor"
import {
  buildCategoryTree,
  filterCategoryTree,
  flattenCategoryTree,
  summarizeCategoryTree,
} from "./category-tree"
import { EmptyState, ErrorState, LoadingState, ui } from "./content-ui"
import { useAllAdminCategories } from "./use-all-categories"

type EditorState =
  | { mode: "edit"; categoryId: string }
  | { mode: "create"; parentId?: string }
  | null

export function CategoryScreen() {
  const t = useTranslations("adminContent.categories")
  const locale = useLocale()
  const query = useAllAdminCategories()
  const [search, setSearch] = useState("")
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [editor, setEditor] = useState<EditorState>(null)

  const categories = useMemo(() => query.data?.items ?? [], [query.data])
  const tree = useMemo(
    () => buildCategoryTree(categories, locale),
    [categories, locale]
  )
  const summary = useMemo(() => summarizeCategoryTree(tree), [tree])
  const searching = search.trim().length > 0
  const rows = useMemo(
    () =>
      flattenCategoryTree(
        filterCategoryTree(tree, search, locale),
        // Khi tìm kiếm luôn mở rộng để thấy kết quả lồng sâu.
        searching ? new Set() : collapsed
      ),
    [collapsed, locale, search, searching, tree]
  )
  const selected =
    editor?.mode === "edit"
      ? categories.find((item) => item.categoryId === editor.categoryId)
      : undefined

  const toggle = (id: string) =>
    setCollapsed((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <section className="space-y-6 text-[#252821]">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[36px] leading-tight font-bold tracking-tight">
            {t("title")}
          </h1>
          <p className={cn(ui.muted, "mt-1 text-sm")}>{t("subtitle")}</p>
        </div>
        <button
          type="button"
          className={ui.primary}
          onClick={() => setEditor({ mode: "create" })}
        >
          <Plus className="size-4" aria-hidden />
          {t("add")}
        </button>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(320px,2fr)]">
        <div className={cn(ui.card, "p-5")}>
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">{t("tree.title")}</h2>
              {query.data && (
                <p className={cn(ui.muted, "text-xs")}>
                  {t("tree.summary", {
                    roots: summary.roots,
                    children: summary.children,
                  })}
                </p>
              )}
            </div>
            <label className="relative w-full sm:w-56">
              <span className="sr-only">{t("tree.search")}</span>
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#9a948b]"
                aria-hidden
              />
              <input
                type="search"
                className={cn(ui.input, "h-10 pl-9")}
                placeholder={t("tree.search")}
                value={search}
                maxLength={100}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
          </div>

          {query.isPending && <LoadingState label={t("tree.loading")} />}
          {query.isError && (
            <ErrorState error={query.error} onRetry={() => query.refetch()} />
          )}
          {query.isSuccess && categories.length === 0 && (
            <EmptyState
              title={t("tree.emptyTitle")}
              description={t("tree.emptyDescription")}
            />
          )}
          {query.isSuccess && categories.length > 0 && rows.length === 0 && (
            <EmptyState title={t("tree.noMatch")} />
          )}
          {rows.length > 0 && (
            <ul aria-label={t("tree.title")} className="grid gap-0.5">
              {rows.map((row) => {
                const id = row.category.categoryId
                const active = selected?.categoryId === id
                const expandable = row.childCount > 0
                const open = searching || !collapsed.has(id)
                return (
                  <li
                    key={id}
                    className={cn(
                      "flex min-h-10 items-center gap-1 rounded-md pr-2 text-sm",
                      active
                        ? "bg-[#e8f3ee] text-[#247456]"
                        : "hover:bg-[#fbf8f3]"
                    )}
                    style={{ paddingLeft: `${row.depth * 20 + 4}px` }}
                  >
                    {expandable ? (
                      <button
                        type="button"
                        className="grid size-7 place-items-center rounded text-[#6b6863] hover:bg-[#efe8de]"
                        aria-label={
                          open ? t("tree.collapse") : t("tree.expand")
                        }
                        aria-expanded={open}
                        disabled={searching}
                        onClick={() => toggle(id)}
                      >
                        {open ? (
                          <ChevronDown className="size-4" aria-hidden />
                        ) : (
                          <ChevronRight className="size-4" aria-hidden />
                        )}
                      </button>
                    ) : (
                      <span
                        className="grid size-7 place-items-center"
                        aria-hidden
                      >
                        <span className="size-1 rounded-full bg-[#b9ae9f]" />
                      </span>
                    )}
                    <button
                      type="button"
                      className={cn(
                        "min-w-0 flex-1 truncate py-2 text-left",
                        row.depth === 0 ? "font-semibold" : "font-medium",
                        active && "font-semibold"
                      )}
                      aria-current={active ? "true" : undefined}
                      onClick={() =>
                        setEditor({ mode: "edit", categoryId: id })
                      }
                    >
                      {row.category.name}
                    </button>
                    {expandable && (
                      <span
                        className={cn(
                          ui.muted,
                          "text-[11px] whitespace-nowrap"
                        )}
                      >
                        {t("tree.childCount", { count: row.childCount })}
                      </span>
                    )}
                    <button
                      type="button"
                      className="ml-1 grid size-7 place-items-center rounded text-[#6b6863] hover:bg-[#efe8de] hover:text-[#247456]"
                      aria-label={t("tree.addChild", {
                        name: row.category.name,
                      })}
                      title={t("tree.addChild", { name: row.category.name })}
                      onClick={() =>
                        setEditor({ mode: "create", parentId: id })
                      }
                    >
                      <Plus className="size-3.5" aria-hidden />
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className="lg:sticky lg:top-6">
          {editor && (editor.mode === "create" || selected) ? (
            <CategoryEditor
              key={
                editor.mode === "edit"
                  ? `edit-${editor.categoryId}-${selected?.updatedAt}`
                  : `create-${editor.parentId ?? "root"}`
              }
              category={selected}
              defaultParentId={
                editor.mode === "create" ? editor.parentId : undefined
              }
              categories={categories}
              onSaved={(saved) =>
                setEditor({ mode: "edit", categoryId: saved.categoryId })
              }
              onDeleted={() => setEditor(null)}
              onCancel={() => setEditor(null)}
            />
          ) : (
            <div className={cn(ui.card, "p-5")}>
              <EmptyState
                title={t("editor.placeholderTitle")}
                description={t("editor.placeholderDescription")}
              />
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
