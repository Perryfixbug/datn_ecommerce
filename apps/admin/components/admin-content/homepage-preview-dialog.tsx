"use client"

import { useTranslations } from "next-intl"
import { useState } from "react"
import { useHomepagePreviewHomepage } from "@shared/api-client/admin"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@shared/ui/components/dialog"
import { cn } from "@shared/ui/lib/utils"

import { EmptyState, ErrorState, LoadingState, ui } from "./content-ui"
import { fromLocalInput } from "./homepage-helpers"
import { ScheduleText } from "./homepage-sections"

/**
 * Xem trước bản nháp tại một thời điểm: backend chỉ trả các thành phần đang
 * bật và nằm trong lịch hiển thị, theo đúng thứ tự.
 */
export function HomepagePreviewDialog({
  open,
  onOpenChange,
  categoryNames,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  categoryNames: Map<string, string>
}) {
  const t = useTranslations("adminContent.homepage")
  const [at, setAt] = useState("")
  const atIso = fromLocalInput(at) ?? undefined
  const query = useHomepagePreviewHomepage(atIso ? { at: atIso } : undefined, {
    query: { enabled: open },
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85svh] overflow-y-auto bg-white text-[#252821] sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold">
            {t("preview.title")}
          </DialogTitle>
          <DialogDescription className="text-xs text-[#6b6863]">
            {t("preview.description")}
          </DialogDescription>
        </DialogHeader>
        <label className={cn(ui.label, "max-w-xs")}>
          {t("preview.at")}
          <input
            type="datetime-local"
            className={ui.input}
            value={at}
            onChange={(event) => setAt(event.target.value)}
          />
        </label>
        {query.isPending && <LoadingState />}
        {query.isError && (
          <ErrorState error={query.error} onRetry={() => query.refetch()} />
        )}
        {query.isSuccess && query.data.items.length === 0 && (
          <EmptyState title={t("preview.empty")} />
        )}
        {query.isSuccess && query.data.items.length > 0 && (
          <ol className="grid gap-2">
            {query.data.items.map((item, index) => (
              <li
                key={item.itemId}
                className={cn(ui.tile, "grid gap-1 px-4 py-3 text-sm")}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">
                    <span className={cn(ui.muted, "mr-2 text-xs")}>
                      {index + 1}.
                    </span>
                    {item.title}
                  </p>
                  <span className={cn(ui.muted, "text-xs")}>
                    {t(`kind.${item.kind}`)} · <ScheduleText item={item} />
                  </span>
                </div>
                {item.kind === "category-section" ? (
                  <p className={cn(ui.muted, "text-xs")}>
                    {item.categoryIds
                      .map(
                        (id) =>
                          categoryNames.get(id) ??
                          t("section.unknownCategory", { id })
                      )
                      .join(", ")}
                  </p>
                ) : (
                  <p className={cn(ui.muted, "truncate text-xs")}>
                    {item.targetUrl}
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
      </DialogContent>
    </Dialog>
  )
}
