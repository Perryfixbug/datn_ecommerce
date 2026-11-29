"use client"

import { ArrowDown, ArrowUp, GripVertical } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { cn } from "@shared/ui/lib/utils"

import { EmptyState, ToggleSwitch, ui } from "./content-ui"
import { moveId, type HomepageItem } from "./homepage-helpers"

/**
 * Danh sách mọi thành phần bản nháp theo thứ tự hiển thị. Kéo-thả hoặc dùng
 * nút lên/xuống để đổi thứ tự; công tắc bật/tắt từng thành phần.
 */
export function HomepageOrderPanel({
  items,
  disabled,
  togglingId,
  onReorder,
  onToggle,
}: {
  items: HomepageItem[]
  disabled: boolean
  togglingId: string | null
  onReorder: (itemIds: string[]) => void
  onToggle: (item: HomepageItem, enabled: boolean) => void
}) {
  const t = useTranslations("adminContent.homepage")
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [overIndex, setOverIndex] = useState<number | null>(null)
  const ids = items.map((item) => item.itemId)

  const move = (index: number, delta: -1 | 1) => {
    const next = moveId(ids, index, delta)
    if (next.join() !== ids.join()) onReorder(next)
  }

  const drop = (target: number) => {
    if (dragIndex === null || dragIndex === target) return
    const next = [...ids]
    const [moved] = next.splice(dragIndex, 1)
    next.splice(target, 0, moved!)
    onReorder(next)
  }

  return (
    <aside className={cn(ui.card, "p-4")} aria-labelledby="homepage-order">
      <h2 id="homepage-order" className="text-lg font-bold">
        {t("order.title")}
      </h2>
      <p className={cn(ui.muted, "mb-3 flex items-center gap-1 text-xs")}>
        {t.rich("order.hint", {
          grip: () => <GripVertical className="size-3" aria-hidden />,
        })}
      </p>
      {items.length === 0 ? (
        <EmptyState title={t("order.empty")} />
      ) : (
        <ol className="grid gap-2">
          {items.map((item, index) => (
            <li
              key={item.itemId}
              draggable={!disabled}
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = "move"
                setDragIndex(index)
              }}
              onDragOver={(event) => {
                if (dragIndex === null) return
                event.preventDefault()
                setOverIndex(index)
              }}
              onDragLeave={() => setOverIndex(null)}
              onDrop={(event) => {
                event.preventDefault()
                drop(index)
                setDragIndex(null)
                setOverIndex(null)
              }}
              onDragEnd={() => {
                setDragIndex(null)
                setOverIndex(null)
              }}
              className={cn(
                "flex items-center gap-2 rounded-lg border bg-white px-2 py-2",
                overIndex === index && dragIndex !== index
                  ? "border-[#247456]"
                  : "border-[#ddd5cb]",
                dragIndex === index && "opacity-60",
                !item.enabled && "bg-[#fbf8f3]"
              )}
            >
              <GripVertical
                className={cn(
                  "size-4 shrink-0 text-[#9a948b]",
                  !disabled && "cursor-grab"
                )}
                aria-hidden
              />
              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    "truncate text-xs font-semibold",
                    !item.enabled && "text-[#6b6863]"
                  )}
                >
                  {item.title}
                </p>
                <p className={cn(ui.muted, "text-[11px]")}>
                  {t(`kind.${item.kind}`)}
                  {item.kind === "category-section" &&
                    ` · ${t("order.categoryCount", { count: item.categoryIds.length })}`}
                </p>
              </div>
              <div className="flex shrink-0 items-center">
                <button
                  type="button"
                  className="grid size-6 place-items-center rounded text-[#6b6863] hover:bg-[#f3efe9] disabled:opacity-30"
                  aria-label={t("order.moveUp", { title: item.title })}
                  disabled={disabled || index === 0}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUp className="size-3.5" aria-hidden />
                </button>
                <button
                  type="button"
                  className="grid size-6 place-items-center rounded text-[#6b6863] hover:bg-[#f3efe9] disabled:opacity-30"
                  aria-label={t("order.moveDown", { title: item.title })}
                  disabled={disabled || index === items.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown className="size-3.5" aria-hidden />
                </button>
              </div>
              <ToggleSwitch
                label={t("order.toggle", { title: item.title })}
                checked={item.enabled}
                disabled={disabled || togglingId === item.itemId}
                onCheckedChange={(checked) => onToggle(item, checked)}
              />
            </li>
          ))}
        </ol>
      )}
    </aside>
  )
}
