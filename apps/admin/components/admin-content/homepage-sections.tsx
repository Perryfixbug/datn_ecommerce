"use client"

import { ImageIcon, Plus } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useState, type ReactNode } from "react"
import { cn } from "@shared/ui/lib/utils"

import { EmptyState, StatusBadge, ui, type BadgeTone } from "./content-ui"
import {
  getItemStatus,
  type HomepageItem,
  type HomepageItemStatus,
} from "./homepage-helpers"

const STATUS_TONE: Record<HomepageItemStatus, BadgeTone> = {
  running: "green",
  scheduled: "amber",
  expired: "red",
  off: "gray",
}

function ItemStatusBadge({ item, now }: { item: HomepageItem; now: number }) {
  const t = useTranslations("adminContent.homepage.status")
  const status = getItemStatus(item, now)
  return <StatusBadge tone={STATUS_TONE[status]}>{t(status)}</StatusBadge>
}

export function ScheduleText({ item }: { item: HomepageItem }) {
  const t = useTranslations("adminContent.homepage")
  const locale = useLocale()
  const short = new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "2-digit",
  })
  const full = new Intl.DateTimeFormat(locale, {
    dateStyle: "short",
    timeStyle: "short",
  })
  if (!item.startsAt && !item.endsAt)
    return <span className={ui.muted}>{t("schedule.always")}</span>
  const start = item.startsAt ? new Date(item.startsAt) : null
  const end = item.endsAt ? new Date(item.endsAt) : null
  return (
    <span
      title={[start, end]
        .map((date) => (date ? full.format(date) : "…"))
        .join(" – ")}
    >
      {start ? short.format(start) : t("schedule.now")}
      {" – "}
      {end ? short.format(end) : t("schedule.open")}
    </span>
  )
}

function Thumbnail({ url, alt }: { url: string | null; alt: string }) {
  const [failed, setFailed] = useState(false)
  return (
    <span className="grid h-10 w-16 shrink-0 place-items-center overflow-hidden rounded-md bg-[#efe8de]">
      {url && !failed ? (
        // Ảnh do nhân viên nhập URL; CSP có thể chặn ảnh khác nguồn nên có
        // phương án dự phòng.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt={alt}
          className="h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <ImageIcon className="size-4 text-[#9a948b]" aria-hidden />
      )}
    </span>
  )
}

function SectionCard({
  title,
  hint,
  action,
  children,
}: {
  title: string
  hint: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className={cn(ui.card, "overflow-hidden")}>
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5 pb-4">
        <div>
          <h2 className="text-lg font-bold">{title}</h2>
          <p className={cn(ui.muted, "text-xs")}>{hint}</p>
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

export function MediaSection({
  kind,
  items,
  now,
  disabled,
  onAdd,
  onEdit,
  onDelete,
}: {
  kind: "banner" | "ad"
  items: HomepageItem[]
  now: number
  disabled: boolean
  onAdd: () => void
  onEdit: (item: HomepageItem) => void
  onDelete: (item: HomepageItem) => void
}) {
  const t = useTranslations("adminContent.homepage")
  const tc = useTranslations("adminContent.common")
  const prefix = kind === "banner" ? "banner" : "ad"
  return (
    <SectionCard
      title={t(`${prefix}.sectionTitle`)}
      hint={t(`${prefix}.sectionHint`)}
      action={
        <button
          type="button"
          className={ui.outlineSm}
          disabled={disabled}
          onClick={onAdd}
        >
          <Plus className="size-3.5" aria-hidden />
          {t(`${prefix}.add`)}
        </button>
      }
    >
      {items.length === 0 ? (
        <div className="px-5 pb-5">
          <EmptyState
            title={t(`${prefix}.emptyTitle`)}
            description={t(`${prefix}.emptyDescription`)}
          />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className={ui.tableHead}>
              <tr>
                <th scope="col" className="px-5 py-2.5">
                  {t(`${prefix}.column`)}
                </th>
                <th scope="col" className="px-3 py-2.5">
                  {t("columns.schedule")}
                </th>
                <th scope="col" className="px-3 py-2.5">
                  {t("columns.status")}
                </th>
                <th scope="col" className="px-5 py-2.5">
                  <span className="sr-only">{t("columns.actions")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr
                  key={item.itemId}
                  className="border-t border-[#ddd5cb] bg-white/40"
                >
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <Thumbnail url={item.imageUrl} alt={item.title} />
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{item.title}</p>
                        <p className={cn(ui.muted, "truncate text-[11px]")}>
                          {item.targetUrl}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-xs whitespace-nowrap">
                    <ScheduleText item={item} />
                  </td>
                  <td className="px-3 py-3">
                    <ItemStatusBadge item={item} now={now} />
                  </td>
                  <td className="px-5 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      className={cn(ui.linkAction, "mr-3")}
                      disabled={disabled}
                      onClick={() => onEdit(item)}
                    >
                      {tc("edit")}
                    </button>
                    <button
                      type="button"
                      className={ui.linkDanger}
                      disabled={disabled}
                      onClick={() => onDelete(item)}
                    >
                      {tc("delete")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  )
}

export function CategorySections({
  items,
  categoryNames,
  now,
  disabled,
  editingId,
  form,
  onAdd,
  onEdit,
  onDelete,
}: {
  items: HomepageItem[]
  categoryNames: Map<string, string>
  now: number
  disabled: boolean
  /** id thành phần đang sửa, `"new"` khi đang thêm. */
  editingId: string | null
  form: ReactNode
  onAdd: () => void
  onEdit: (item: HomepageItem) => void
  onDelete: (item: HomepageItem) => void
}) {
  const t = useTranslations("adminContent.homepage")
  const tc = useTranslations("adminContent.common")
  return (
    <SectionCard
      title={t("section.sectionTitle")}
      hint={t("section.sectionHint")}
      action={
        <button
          type="button"
          className={cn(ui.linkAction, "inline-flex items-center gap-1 pt-1")}
          disabled={disabled || editingId !== null}
          onClick={onAdd}
        >
          <Plus className="size-3.5" aria-hidden />
          {t("section.add")}
        </button>
      }
    >
      <div className="grid gap-3 px-5 pb-5">
        {editingId === "new" && form}
        {items.length === 0 && editingId !== "new" && (
          <EmptyState
            title={t("section.emptyTitle")}
            description={t("section.emptyDescription")}
          />
        )}
        {items.map((item) =>
          editingId === item.itemId ? (
            <div key={item.itemId}>{form}</div>
          ) : (
            <article
              key={item.itemId}
              className={cn(ui.tile, "grid gap-3 p-4")}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <h3 className="truncate text-sm font-semibold">
                    {item.title}
                  </h3>
                  <ItemStatusBadge item={item} now={now} />
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className={ui.muted}>
                    <ScheduleText item={item} />
                  </span>
                  <button
                    type="button"
                    className={ui.linkAction}
                    disabled={disabled || editingId !== null}
                    onClick={() => onEdit(item)}
                  >
                    {tc("edit")}
                  </button>
                  <button
                    type="button"
                    className={ui.linkDanger}
                    disabled={disabled}
                    onClick={() => onDelete(item)}
                  >
                    {tc("delete")}
                  </button>
                </div>
              </div>
              <ul className="flex flex-wrap gap-1.5">
                {item.categoryIds.map((id) => (
                  <li
                    key={id}
                    className="rounded-full border border-[#d8ccbe] bg-white px-3 py-1 text-xs"
                  >
                    {categoryNames.get(id) ??
                      t("section.unknownCategory", { id })}
                  </li>
                ))}
              </ul>
            </article>
          )
        )}
      </div>
    </SectionCard>
  )
}
