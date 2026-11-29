"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { ImageIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { Controller, useForm, useWatch } from "react-hook-form"
import { toast } from "sonner"
import { z } from "zod"
import * as admin from "@shared/api-contract/admin"
import { cn } from "@shared/ui/lib/utils"

import { normalizeFieldName, readApiError } from "./api-error"
import { ToggleSwitch, ui, useApiErrorMessage } from "./content-ui"
import {
  fromLocalInput,
  isScheduleOrdered,
  toLocalInput,
  type HomepageItem,
} from "./homepage-helpers"
import type { HomepageActions } from "./use-homepage-actions"

// Banner và quảng cáo dùng chung kiểu `AdminHomepageMediaInput` nên giới hạn
// lấy từ hằng số sinh ra cho banner. Thông điệp lỗi là khóa i18n.
const mediaFormSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "titleRequired")
      .max(admin.homepageCreateHomepageBannerBodyTwoTitleMax, "titleTooLong"),
    targetUrl: z
      .string()
      .trim()
      .min(1, "targetRequired")
      .max(admin.homepageCreateHomepageBannerBodyTwoTargetUrlMax, "urlTooLong")
      .regex(
        admin.homepageCreateHomepageBannerBodyTwoTargetUrlRegExp,
        "targetInvalid"
      ),
    imageUrl: z
      .string()
      .trim()
      .min(1, "imageRequired")
      .max(admin.homepageCreateHomepageBannerBodyTwoImageUrlMax, "urlTooLong")
      .regex(
        admin.homepageCreateHomepageBannerBodyTwoImageUrlRegExp,
        "imageInvalid"
      ),
    startsAt: z.string(),
    endsAt: z.string(),
    enabled: z.boolean(),
  })
  .refine((values) => isScheduleOrdered(values.startsAt, values.endsAt), {
    message: "scheduleOrder",
    path: ["endsAt"],
  })

type MediaFormInput = z.input<typeof mediaFormSchema>
type MediaFormOutput = z.output<typeof mediaFormSchema>
type FieldName = keyof MediaFormInput

export function HomepageMediaForm({
  kind,
  item,
  version,
  actions,
  onDone,
}: {
  kind: "banner" | "ad"
  item?: HomepageItem
  version: number
  actions: HomepageActions
  onDone: () => void
}) {
  const t = useTranslations("adminContent.homepage")
  const tc = useTranslations("adminContent.common")
  const errorMessage = useApiErrorMessage()
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [imageFailed, setImageFailed] = useState(false)
  const form = useForm<MediaFormInput, unknown, MediaFormOutput>({
    resolver: zodResolver(mediaFormSchema),
    defaultValues: {
      title: item?.title ?? "",
      targetUrl: item?.targetUrl ?? "",
      imageUrl: item?.imageUrl ?? "",
      startsAt: toLocalInput(item?.startsAt ?? null),
      endsAt: toLocalInput(item?.endsAt ?? null),
      enabled: item?.enabled ?? true,
    },
  })
  const { errors } = form.formState
  const imageUrl = useWatch({ control: form.control, name: "imageUrl" }).trim()
  const previewable =
    admin.homepageCreateHomepageBannerBodyTwoImageUrlRegExp.test(imageUrl)
  const prefix = kind === "banner" ? "banner" : "ad"
  const idPrefix = `${prefix}-${item?.itemId ?? "new"}`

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
    actions.saveMedia(
      kind,
      item?.itemId,
      {
        version,
        title: values.title,
        targetUrl: values.targetUrl,
        imageUrl: values.imageUrl,
        enabled: values.enabled,
        startsAt: fromLocalInput(values.startsAt),
        endsAt: fromLocalInput(values.endsAt),
      },
      {
        onSuccess: () => {
          setSubmitting(false)
          toast.success(t(item ? `${prefix}.updated` : `${prefix}.created`))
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

  const field = (name: FieldName, label: string, required = false) => (
    <label className={ui.label} htmlFor={`${idPrefix}-${name}`}>
      <span>
        {label} {required && <span className="text-[#b42318]">*</span>}
      </span>
    </label>
  )

  return (
    <form
      noValidate
      onSubmit={submit}
      className={cn(ui.card, "grid gap-4 p-5")}
      aria-labelledby={`${idPrefix}-title-heading`}
    >
      <h3 id={`${idPrefix}-title-heading`} className="text-base font-bold">
        {t(item ? `${prefix}.editTitle` : `${prefix}.createTitle`)}
      </h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          {field("title", t("fields.title"), true)}
          <input
            id={`${idPrefix}-title`}
            className={ui.input}
            maxLength={admin.homepageCreateHomepageBannerBodyTwoTitleMax}
            aria-invalid={Boolean(errors.title)}
            disabled={submitting}
            {...form.register("title")}
          />
          {message("title") && (
            <span className={ui.fieldError}>{message("title")}</span>
          )}
        </div>
        <div className="grid gap-1.5">
          {field("targetUrl", t("fields.targetUrl"), true)}
          <input
            id={`${idPrefix}-targetUrl`}
            className={ui.input}
            placeholder="/khuyen-mai/..."
            maxLength={admin.homepageCreateHomepageBannerBodyTwoTargetUrlMax}
            aria-invalid={Boolean(errors.targetUrl)}
            disabled={submitting}
            {...form.register("targetUrl")}
          />
          {message("targetUrl") ? (
            <span className={ui.fieldError}>{message("targetUrl")}</span>
          ) : (
            <span className={cn(ui.muted, "text-[11px]")}>
              {t("fields.targetHint")}
            </span>
          )}
        </div>
        <div className="grid gap-1.5">
          {field("startsAt", t("fields.startsAt"))}
          <input
            id={`${idPrefix}-startsAt`}
            type="datetime-local"
            className={ui.input}
            aria-invalid={Boolean(errors.startsAt)}
            disabled={submitting}
            {...form.register("startsAt")}
          />
        </div>
        <div className="grid gap-1.5">
          {field("endsAt", t("fields.endsAt"))}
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

      <div className="grid gap-1.5">
        {field("imageUrl", t("fields.imageUrl"), true)}
        <input
          id={`${idPrefix}-imageUrl`}
          className={ui.input}
          placeholder="https://.../banner.webp"
          maxLength={admin.homepageCreateHomepageBannerBodyTwoImageUrlMax}
          aria-invalid={Boolean(errors.imageUrl)}
          disabled={submitting}
          {...form.register("imageUrl", {
            onChange: () => setImageFailed(false),
          })}
        />
        {message("imageUrl") ? (
          <span className={ui.fieldError}>{message("imageUrl")}</span>
        ) : (
          <span className={cn(ui.muted, "text-[11px]")}>
            {t(`${prefix}.imageHint`)}
          </span>
        )}
        <div
          className={cn(
            "grid min-h-28 place-items-center overflow-hidden rounded-lg border border-dashed border-[#d8ccbe] bg-[#fbf8f3]",
            kind === "banner" ? "aspect-[3/1]" : "aspect-[17/6]",
            "max-h-48 w-full"
          )}
        >
          {previewable && !imageFailed ? (
            // Ảnh do người dùng nhập URL, không qua next/image vì không có
            // domain cấu hình sẵn; CSP có thể chặn ảnh khác nguồn.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageUrl}
              alt={t("fields.imagePreview")}
              className="h-full w-full object-cover"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <span
              className={cn(ui.muted, "flex items-center gap-2 px-4 text-xs")}
            >
              <ImageIcon className="size-4" aria-hidden />
              {imageFailed ? t("fields.imageFailed") : t("fields.imageEmpty")}
            </span>
          )}
        </div>
      </div>

      <label className="flex items-center justify-between gap-3 text-sm">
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
      </label>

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
          {submitting ? tc("saving") : t(`${prefix}.save`)}
        </button>
      </div>
    </form>
  )
}
