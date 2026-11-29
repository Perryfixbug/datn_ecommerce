"use client"

import { Eye, Send } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useMemo, useState } from "react"
import { toast } from "sonner"
import { useHomepageGetHomepage } from "@shared/api-client/admin"
import { cn } from "@shared/ui/lib/utils"

import {
  ConfirmDialog,
  ErrorState,
  LoadingState,
  ui,
  useApiErrorMessage,
} from "./content-ui"
import {
  countDraftChanges,
  groupItemsByKind,
  type HomepageItem,
} from "./homepage-helpers"
import { HomepageMediaForm } from "./homepage-media-form"
import { HomepageOrderPanel } from "./homepage-order-panel"
import { HomepagePreviewDialog } from "./homepage-preview-dialog"
import { HomepageSectionForm } from "./homepage-section-form"
import { CategorySections, MediaSection } from "./homepage-sections"
import { useAllAdminCategories } from "./use-all-categories"
import { useHomepageActions } from "./use-homepage-actions"

type Editing =
  | { kind: "banner" | "ad"; item?: HomepageItem }
  | { kind: "category-section"; item?: HomepageItem }
  | null

export function HomepageScreen() {
  const t = useTranslations("adminContent.homepage")
  const tc = useTranslations("adminContent.common")
  const locale = useLocale()
  const errorMessage = useApiErrorMessage()
  const query = useHomepageGetHomepage()
  const categoriesQuery = useAllAdminCategories()
  const actions = useHomepageActions()
  // Mốc thời gian cố định cho lần hiển thị để tính trạng thái lịch.
  const [now] = useState(() => Date.now())
  const [editing, setEditing] = useState<Editing>(null)
  const [deleting, setDeleting] = useState<HomepageItem | null>(null)
  const [confirmPublish, setConfirmPublish] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  const config = query.data
  const groups = useMemo(
    () => groupItemsByKind(config?.draft.items ?? []),
    [config]
  )
  const categoryNames = useMemo(
    () =>
      new Map(
        (categoriesQuery.data?.items ?? []).map((item) => [
          item.categoryId,
          item.name,
        ])
      ),
    [categoriesQuery.data]
  )
  const changes = config ? countDraftChanges(config.draft, config.published) : 0
  // Lần đầu (chưa có bản công khai) vẫn cho xuất bản kể cả khi nháp rỗng.
  const canPublish = Boolean(config) && (changes > 0 || !config?.published)
  const busy = actions.isPending

  const fail = (error: unknown) => toast.error(errorMessage(error))

  const publishedAt = config?.publishedAt
    ? new Intl.DateTimeFormat(locale, {
        dateStyle: "short",
        timeStyle: "short",
      }).format(new Date(config.publishedAt))
    : null

  const mediaForm = (kind: "banner" | "ad") =>
    config && editing?.kind === kind ? (
      <HomepageMediaForm
        key={`${kind}-${editing.item?.itemId ?? "new"}`}
        kind={kind}
        item={editing.item}
        version={config.version}
        actions={actions}
        onDone={() => setEditing(null)}
      />
    ) : null

  return (
    <section className="space-y-6 text-[#252821]">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[36px] leading-tight font-bold tracking-tight">
            {t("title")}
          </h1>
          <p className={cn(ui.muted, "mt-1 text-sm")}>{t("subtitle")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={ui.outline}
            disabled={!config}
            onClick={() => setPreviewOpen(true)}
          >
            <Eye className="size-4" aria-hidden />
            {t("preview.open")}
          </button>
          <button
            type="button"
            className={ui.primary}
            disabled={!canPublish || busy}
            onClick={() => setConfirmPublish(true)}
          >
            <Send className="size-4" aria-hidden />
            {actions.isPublishing ? tc("processing") : t("publish.action")}
          </button>
        </div>
      </header>

      {query.isPending && <LoadingState label={t("loading")} />}
      {query.isError && (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      )}

      {config && (
        <>
          <p
            role="status"
            className={cn(
              "rounded-lg px-4 py-3 text-xs",
              changes > 0
                ? "bg-[#e7eef8] text-[#2b4c7e]"
                : "bg-[#e8f3ee] text-[#247456]"
            )}
          >
            {changes > 0
              ? t("draft.pending", { count: changes, version: config.version })
              : t("draft.synced", { version: config.version })}
            {" · "}
            {publishedAt && config.publishedVersion !== null
              ? t("draft.lastPublished", {
                  time: publishedAt,
                  version: config.publishedVersion,
                })
              : t("draft.neverPublished")}
          </p>

          <div className="grid items-start gap-5 lg:grid-cols-[minmax(240px,1fr)_minmax(0,2.3fr)]">
            <div className="lg:sticky lg:top-6">
              <HomepageOrderPanel
                items={config.draft.items}
                disabled={busy}
                togglingId={togglingId}
                onReorder={(itemIds) =>
                  actions.reorder(itemIds, config.version, {
                    onSuccess: () => toast.success(t("order.saved")),
                    onError: fail,
                  })
                }
                onToggle={(item, enabled) => {
                  setTogglingId(item.itemId)
                  actions.setEnabled(item, enabled, config.version, {
                    onSuccess: () => {
                      setTogglingId(null)
                      toast.success(
                        t(enabled ? "order.enabled" : "order.disabled", {
                          title: item.title,
                        })
                      )
                    },
                    onError: (error) => {
                      setTogglingId(null)
                      fail(error)
                    },
                  })
                }}
              />
            </div>

            <div className="grid gap-5">
              <MediaSection
                kind="banner"
                items={groups.banner}
                now={now}
                disabled={busy}
                onAdd={() => setEditing({ kind: "banner" })}
                onEdit={(item) => setEditing({ kind: "banner", item })}
                onDelete={setDeleting}
              />
              {mediaForm("banner")}
              <MediaSection
                kind="ad"
                items={groups.ad}
                now={now}
                disabled={busy}
                onAdd={() => setEditing({ kind: "ad" })}
                onEdit={(item) => setEditing({ kind: "ad", item })}
                onDelete={setDeleting}
              />
              {mediaForm("ad")}
              <CategorySections
                items={groups["category-section"]}
                categoryNames={categoryNames}
                now={now}
                disabled={busy}
                editingId={
                  editing?.kind === "category-section"
                    ? (editing.item?.itemId ?? "new")
                    : null
                }
                form={
                  editing?.kind === "category-section" ? (
                    <HomepageSectionForm
                      key={editing.item?.itemId ?? "new"}
                      item={editing.item}
                      version={config.version}
                      categories={categoriesQuery.data?.items ?? []}
                      actions={actions}
                      onDone={() => setEditing(null)}
                    />
                  ) : null
                }
                onAdd={() => setEditing({ kind: "category-section" })}
                onEdit={(item) =>
                  setEditing({ kind: "category-section", item })
                }
                onDelete={setDeleting}
              />
              {categoriesQuery.isError && (
                <p role="alert" className={ui.fieldError}>
                  {t("section.categoriesFailed")}
                </p>
              )}
            </div>
          </div>

          <ConfirmDialog
            open={deleting !== null}
            onOpenChange={(open) => {
              if (!open) setDeleting(null)
            }}
            title={t("confirmDelete.title")}
            description={t("confirmDelete.description", {
              title: deleting?.title ?? "",
            })}
            confirmLabel={tc("delete")}
            destructive
            pending={busy}
            onConfirm={() => {
              if (!deleting) return
              const item = deleting
              actions.removeItem(item, config.version, {
                onSuccess: () => {
                  setDeleting(null)
                  if (editing?.item?.itemId === item.itemId) setEditing(null)
                  toast.success(t("confirmDelete.done", { title: item.title }))
                },
                onError: (error) => {
                  setDeleting(null)
                  fail(error)
                },
              })
            }}
          />
          <ConfirmDialog
            open={confirmPublish}
            onOpenChange={setConfirmPublish}
            title={t("publish.confirmTitle")}
            description={t("publish.confirmDescription", {
              count: changes,
              version: config.version,
            })}
            confirmLabel={t("publish.action")}
            pending={actions.isPublishing}
            onConfirm={() =>
              actions.publish(config.version, {
                onSuccess: () => {
                  setConfirmPublish(false)
                  toast.success(t("publish.done"))
                },
                onError: (error) => {
                  setConfirmPublish(false)
                  fail(error)
                },
              })
            }
          />
          <HomepagePreviewDialog
            open={previewOpen}
            onOpenChange={setPreviewOpen}
            categoryNames={categoryNames}
          />
        </>
      )}
    </section>
  )
}
