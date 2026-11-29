"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { X } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useMemo, useState } from "react"
import { Controller, useForm } from "react-hook-form"
import { toast } from "sonner"
import { z } from "zod"
import * as admin from "@shared/api-contract/admin"
import { cn } from "@shared/ui/lib/utils"

import { normalizeFieldName, readApiError } from "./api-error"
import { buildCategoryTree, flattenCategoryTree } from "./category-tree"
import { ToggleSwitch, ui, useApiErrorMessage } from "./content-ui"
import {
  fromLocalInput,
  isScheduleOrdered,
  toLocalInput,
  type HomepageItem,
} from "./homepage-helpers"
import type { AdminCategory } from "./use-all-categories"
import type { HomepageActions } from "./use-homepage-actions"

const MAX_CATEGORIES =
  admin.homepageCreateHomepageCategorySectionBodyTwoCategoryIdsMax

const sectionFormSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "titleRequired")
      .max(
        admin.homepageCreateHomepageCategorySectionBodyTwoTitleMax,
        "titleTooLong"
      ),
    categoryIds: z
      .array(
        z
          .string()
          .regex(
            admin.homepageCreateHomepageCategorySectionBodyTwoCategoryIdsItemRegExp,
            "categoriesInvalid"
          )
      )
      .min(1, "categoriesRequired")
      .max(MAX_CATEGORIES, "categoriesTooMany"),
    startsAt: z.string(),
    endsAt: z.string(),
    enabled: z.boolean(),
  })
  .refine((values) => isScheduleOrdered(values.startsAt, values.endsAt), {
    message: "scheduleOrder",
    path: ["endsAt"],
  })

type SectionFormInput = z.input<typeof sectionFormSchema>
type SectionFormOutput = z.output<typeof sectionFormSchema>
type FieldName = keyof SectionFormInput

export function HomepageSectionForm({
  item,
  version,
  categories,
  actions,
  onDone,
}: {
  item?: HomepageItem
  version: number
  categories: AdminCategory[]
  actions: HomepageActions
  onDone: () => void
}) {
  const t = useTranslations("adminContent.homepage")
  const tc = useTranslations("adminContent.common")
  const locale = useLocale()
  const errorMessage = useApiErrorMessage()
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const form = useForm<SectionFormInput, unknown, SectionFormOutput>({
    resolver: zodResolver(sectionFormSchema),
    defaultValues: {
      title: item?.title ?? "",
      categoryIds: item?.categoryIds ?? [],
      startsAt: toLocalInput(item?.startsAt ?? null),
      endsAt: toLocalInput(item?.endsAt ?? null),
      enabled: item?.enabled ?? true,
    },
  })
  const { errors } = form.formState
  const names = useMemo(
    () => new Map(categories.map((item) => [item.categoryId, item.name])),
    [categories]
  )
  const options = useMemo(
    () => flattenCategoryTree(buildCategoryTree(categories, locale)),
    [categories, locale]
  )
  const idPrefix = `section-${item?.itemId ?? "new"}`

  const message = (name: FieldName) => {
    const error = errors[name]
    if (!error?.message) return null
    return error.type === "server"
      ? error.message
      : t(`errors.${error.message}`)
  }

  const submit = form.handleSubmit((values) => {
    setFormError(null)
    setSubmitting(true)
    actions.saveSection(
      item?.itemId,
      {
        version,
        title: values.title,
        categoryIds: values.categoryIds,
        enabled: values.enabled,
        startsAt: fromLocalInput(values.startsAt),
        endsAt: fromLocalInput(values.endsAt),
      },
      {
        onSuccess: () => {
          setSubmitting(false)
          toast.success(t(item ? "section.updated" : "section.created"))
          onDone()
        },
        onError: (error) => {
          setSubmitting(false)
          const info = readApiError(error)
          const fields = new Set<string>(Object.keys(form.getValues()))
          for (const detail of info.fields) {
            const name = normalizeFieldName(detail.field)
            if (fields.has(name))
              form.setError(name as FieldName, {
                type: "server",
                message: detail.message,
              })
          }
          const text = errorMessage(error)
          setFormError(text)
          toast.error(text)
        },
      }
    )
  })

  return (
    <form
      noValidate
      onSubmit={submit}
      className={cn(ui.tile, "grid gap-4 p-4")}
      aria-labelledby={`${idPrefix}-heading`}
    >
      <h3 id={`${idPrefix}-heading`} className="text-sm font-bold">
        {t(item ? "section.editTitle" : "section.createTitle")}
      </h3>
      <div className="grid gap-1.5">
        <label className={ui.label} htmlFor={`${idPrefix}-title`}>
          <span>
            {t("fields.title")} <span className="text-[#b42318]">*</span>
          </span>
        </label>
        <input
          id={`${idPrefix}-title`}
          className={ui.input}
          maxLength={admin.homepageCreateHomepageCategorySectionBodyTwoTitleMax}
          aria-invalid={Boolean(errors.title)}
          disabled={submitting}
          {...form.register("title")}
        />
        {message("title") && (
          <span className={ui.fieldError}>{message("title")}</span>
        )}
      </div>

      <Controller
        control={form.control}
        name="categoryIds"
        render={({ field: { value, onChange } }) => (
          <div className="grid gap-2">
            <label className={ui.label} htmlFor={`${idPrefix}-add-category`}>
              <span>
                {t("fields.categories")}{" "}
                <span className="text-[#b42318]">*</span>{" "}
                <span className={cn(ui.muted, "font-normal")}>
                  {t("section.selectedCount", {
                    count: value.length,
                    max: MAX_CATEGORIES,
                  })}
                </span>
              </span>
            </label>
            {value.length > 0 && (
              <ul className="flex flex-wrap gap-1.5">
                {value.map((id) => (
                  <li
                    key={id}
                    className="inline-flex items-center gap-1 rounded-full border border-[#d8ccbe] bg-white py-1 pr-1.5 pl-3 text-xs"
                  >
                    {names.get(id) ?? t("section.unknownCategory", { id })}
                    <button
                      type="button"
                      className="grid size-5 place-items-center rounded-full text-[#6b6863] hover:bg-[#f3efe9]"
                      aria-label={t("section.removeCategory", {
                        name: names.get(id) ?? id,
                      })}
                      disabled={submitting}
                      onClick={() =>
                        onChange(value.filter((current) => current !== id))
                      }
                    >
                      <X className="size-3" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <select
              id={`${idPrefix}-add-category`}
              className={ui.input}
              value=""
              aria-invalid={Boolean(errors.categoryIds)}
              disabled={submitting || value.length >= MAX_CATEGORIES}
              onChange={(event) => {
                const id = event.target.value
                if (id && !value.includes(id)) onChange([...value, id])
              }}
            >
              <option value="">{t("section.addCategory")}</option>
              {options.map((row) => (
                <option
                  key={row.category.categoryId}
                  value={row.category.categoryId}
                  disabled={value.includes(row.category.categoryId)}
                >
                  {`${"  ".repeat(row.depth)}${row.depth ? "· " : ""}${row.category.name}`}
                </option>
              ))}
            </select>
            {message("categoryIds") && (
              <span className={ui.fieldError}>{message("categoryIds")}</span>
            )}
          </div>
        )}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <label className={ui.label} htmlFor={`${idPrefix}-startsAt`}>
            {t("fields.startsAt")}
          </label>
          <input
            id={`${idPrefix}-startsAt`}
            type="datetime-local"
            className={ui.input}
            disabled={submitting}
            {...form.register("startsAt")}
          />
        </div>
        <div className="grid gap-1.5">
          <label className={ui.label} htmlFor={`${idPrefix}-endsAt`}>
            {t("fields.endsAt")}
          </label>
          <input
            id={`${idPrefix}-endsAt`}
            type="datetime-local"
            className={ui.input}
            aria-invalid={Boolean(errors.endsAt)}
            disabled={submitting}
            {...form.register("endsAt")}
          />
          {message("endsAt") && (
            <span className={ui.fieldError}>{message("endsAt")}</span>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 text-sm">
        <span>{t("fields.enabled")}</span>
        <Controller
          control={form.control}
          name="enabled"
          render={({ field: { value, onChange } }) => (
            <ToggleSwitch
              label={t("fields.enabled")}
              checked={value}
              onCheckedChange={onChange}
              disabled={submitting}
            />
          )}
        />
      </div>

      {formError && (
        <p
          role="alert"
          className="rounded-lg bg-[#fde8e6] px-3 py-2.5 text-xs text-[#b42318]"
        >
          {formError}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          className={ui.outline}
          disabled={submitting}
          onClick={onDone}
        >
          {tc("cancel")}
        </button>
        <button
          type="submit"
          className={ui.primary}
          disabled={submitting || actions.isPending}
        >
          {submitting ? tc("saving") : t("section.save")}
        </button>
      </div>
    </form>
  )
}
