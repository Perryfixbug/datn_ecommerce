"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useMemo, useState } from "react"
import { Controller, useForm } from "react-hook-form"
import { toast } from "sonner"
import { z } from "zod"
import {
  useCategoriesCreateAdminCategory,
  useCategoriesDeleteAdminCategory,
  useCategoriesUpdateAdminCategory,
} from "@shared/api-client/admin"
import * as admin from "@shared/api-contract/admin"
import { AnhaSelect } from "@shared/ui/components/anha-select"
import { cn } from "@shared/ui/lib/utils"

import { apiErrorKind, normalizeFieldName, readApiError } from "./api-error"
import {
  buildCategoryTree,
  collectDescendantIds,
  flattenCategoryTree,
} from "./category-tree"
import { ConfirmDialog, ui, useApiErrorMessage } from "./content-ui"
import { CATEGORIES_QUERY_ROOT, type AdminCategory } from "./use-all-categories"

// Thông điệp lỗi là khóa i18n trong `adminContent.categories.errors`.
const categoryFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "nameRequired")
    .max(admin.categoriesCreateAdminCategoryBodyNameMax, "nameTooLong")
    .regex(admin.categoriesCreateAdminCategoryBodyNameRegExp, "nameRequired"),
  parentId: z
    .string()
    .refine(
      (value) =>
        !value ||
        admin.categoriesCreateAdminCategoryBodyParentIdOneRegExp.test(value),
      "parentInvalid"
    ),
})

type CategoryFormInput = z.input<typeof categoryFormSchema>
type CategoryFormOutput = z.output<typeof categoryFormSchema>

export function CategoryEditor({
  category,
  defaultParentId,
  categories,
  onSaved,
  onDeleted,
  onCancel,
}: {
  category?: AdminCategory
  defaultParentId?: string
  categories: AdminCategory[]
  onSaved: (category: AdminCategory) => void
  onDeleted: () => void
  onCancel: () => void
}) {
  const t = useTranslations("adminContent.categories")
  const tc = useTranslations("adminContent.common")
  const errorMessage = useApiErrorMessage()
  const queryClient = useQueryClient()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [serverError, setServerError] = useState<{
    tone: "amber" | "red"
    message: string
  } | null>(null)

  const form = useForm<CategoryFormInput, unknown, CategoryFormOutput>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: {
      name: category?.name ?? "",
      parentId: category?.parentId ?? defaultParentId ?? "",
    },
  })
  const { errors } = form.formState

  // Không cho chọn chính nó hoặc hậu duệ làm cha để tránh chu trình.
  const parentOptions = useMemo(() => {
    const blocked = category
      ? collectDescendantIds(categories, category.categoryId)
      : new Set<string>()
    return flattenCategoryTree(buildCategoryTree(categories)).filter(
      (row) => !blocked.has(row.category.categoryId)
    )
  }, [categories, category])

  const childCount = category
    ? categories.filter((item) => item.parentId === category.categoryId).length
    : 0
  const byId = useMemo(
    () => new Map(categories.map((item) => [item.categoryId, item])),
    [categories]
  )
  const path = useMemo(() => {
    if (!category) return []
    const names: string[] = []
    const seen = new Set<string>()
    let current: AdminCategory | undefined = category
    while (current && !seen.has(current.categoryId)) {
      seen.add(current.categoryId)
      names.unshift(current.name)
      current = current.parentId ? byId.get(current.parentId) : undefined
    }
    return names
  }, [byId, category])

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: CATEGORIES_QUERY_ROOT })

  const handleError = (error: unknown) => {
    const info = readApiError(error)
    for (const field of info.fields) {
      const name = normalizeFieldName(field.field)
      if (name === "name" || name === "parentId")
        form.setError(name, { type: "server", message: field.message })
    }
    const message = errorMessage(error)
    setServerError({
      tone: apiErrorKind(info) === "conflict" ? "amber" : "red",
      message,
    })
    toast.error(message)
  }

  const create = useCategoriesCreateAdminCategory({
    mutation: {
      onSuccess: async (saved) => {
        toast.success(t("toast.created", { name: saved.name }))
        await invalidate()
        onSaved(saved)
      },
      onError: handleError,
    },
  })
  const update = useCategoriesUpdateAdminCategory({
    mutation: {
      onSuccess: async (saved) => {
        toast.success(t("toast.updated", { name: saved.name }))
        await invalidate()
        onSaved(saved)
      },
      onError: handleError,
    },
  })
  const remove = useCategoriesDeleteAdminCategory({
    mutation: {
      onSuccess: async () => {
        toast.success(t("toast.deleted", { name: category?.name ?? "" }))
        setConfirmDelete(false)
        await invalidate()
        onDeleted()
      },
      onError: (error) => {
        setConfirmDelete(false)
        handleError(error)
      },
    },
  })
  const pending = create.isPending || update.isPending || remove.isPending

  const submit = form.handleSubmit((values) => {
    setServerError(null)
    const data = { name: values.name, parentId: values.parentId || null }
    if (category) update.mutate({ categoryId: category.categoryId, data })
    else create.mutate({ data })
  })

  const fieldError = (key: "name" | "parentId") => {
    const error = errors[key]
    if (!error?.message) return null
    return error.type === "server"
      ? error.message
      : t(`errors.${error.message}`)
  }

  return (
    <form
      method="post"
      noValidate
      onSubmit={submit}
      className={cn(ui.card, "grid content-start gap-4 p-5")}
      aria-labelledby="category-editor-title"
    >
      <div>
        <h2 id="category-editor-title" className="text-lg font-bold">
          {category ? t("editor.editTitle") : t("editor.createTitle")}
        </h2>
        <p className={cn(ui.muted, "mt-0.5 text-xs")}>
          {category
            ? [
                path.join(" / "),
                t("editor.childCount", { count: childCount }),
              ].join(" · ")
            : t("editor.createHint")}
        </p>
      </div>

      <label className={ui.label}>
        <span>
          {t("fields.name")} <span className="text-[#b42318]">*</span>
        </span>
        <input
          className={ui.input}
          autoComplete="off"
          maxLength={admin.categoriesCreateAdminCategoryBodyNameMax}
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? "category-name-error" : undefined}
          disabled={pending}
          {...form.register("name")}
        />
        {fieldError("name") && (
          <span id="category-name-error" className={ui.fieldError}>
            {fieldError("name")}
          </span>
        )}
      </label>

      <label className={ui.label}>
        {t("fields.parent")}
        <Controller
          control={form.control}
          name="parentId"
          render={({ field }) => (
            <AnhaSelect
              className={ui.input}
              aria-invalid={Boolean(errors.parentId)}
              disabled={pending}
              value={field.value}
              onValueChange={field.onChange}
              options={[
                { value: "", label: t("fields.rootOption") },
                ...parentOptions.map((row) => ({
                  value: row.category.categoryId,
                  label: `${"  ".repeat(row.depth)}${row.depth ? "· " : ""}${row.category.name}`,
                })),
              ]}
            />
          )}
        />
        {fieldError("parentId") && (
          <span className={ui.fieldError}>{fieldError("parentId")}</span>
        )}
      </label>

      {category && childCount > 0 && (
        <p className="rounded-lg bg-[#fbf0dc] px-3 py-2.5 text-xs leading-5 text-[#a16207]">
          {t("editor.deleteBlockedChildren", { count: childCount })}
        </p>
      )}
      {serverError && (
        <p
          role="alert"
          className={cn(
            "rounded-lg px-3 py-2.5 text-xs leading-5",
            serverError.tone === "amber"
              ? "bg-[#fbf0dc] text-[#a16207]"
              : "bg-[#fde8e6] text-[#b42318]"
          )}
        >
          {serverError.message}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        {category ? (
          <button
            type="button"
            className={ui.danger}
            disabled={pending || childCount > 0}
            onClick={() => setConfirmDelete(true)}
          >
            {tc("delete")}
          </button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <button
            type="button"
            className={ui.outline}
            disabled={pending}
            onClick={onCancel}
          >
            {tc("cancel")}
          </button>
          <button type="submit" className={ui.primary} disabled={pending}>
            {create.isPending || update.isPending ? tc("saving") : tc("save")}
          </button>
        </div>
      </div>

      {category && (
        <ConfirmDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title={t("confirmDelete.title")}
          description={t("confirmDelete.description", { name: category.name })}
          confirmLabel={tc("delete")}
          destructive
          pending={remove.isPending}
          onConfirm={() => {
            setServerError(null)
            remove.mutate({ categoryId: category.categoryId })
          }}
        />
      )}
    </form>
  )
}
