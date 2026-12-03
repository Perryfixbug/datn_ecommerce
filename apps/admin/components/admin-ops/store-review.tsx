"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useQueryClient } from "@tanstack/react-query"
import { useLocale, useTranslations } from "next-intl"
import { useId, useRef, useState, type ReactNode } from "react"
import { Controller, useForm } from "react-hook-form"
import { toast } from "sonner"
import { z } from "zod"
import {
  getStoresGetAdminStoreQueryKey,
  getStoresListAdminStoresQueryKey,
  useStoresApproveAdminStore,
  useStoresGetAdminStore,
  useStoresLockAdminStore,
  useStoresRejectAdminStore,
  useStoresUnlockAdminStore,
} from "@shared/api-client/admin"
import * as admin from "@shared/api-contract/admin"
import { AnhaSelect } from "@shared/ui/components/anha-select"
import { cn } from "@shared/ui/lib/utils"

import { Link } from "@/i18n/navigation"

import {
  STORE_BADGE_TONE,
  buildReason,
  formatDate,
  formatDateTime,
  getApiErrorKind,
  getStoreActions,
  getStoreBadge,
  maskPhone,
  type StoreDetail,
} from "./ops-helpers"
import {
  ConfirmDialog,
  OpsAvatar,
  OpsBadge,
  OpsError,
  OpsLoading,
  ReasonDialog,
  cardClass,
  fieldClass,
  pillDanger,
  pillPrimary,
} from "./ops-ui"
import { StoreIdentity } from "./store-identity"
import { InfoChangeCard } from "./store-info-changes"

// Lý do từ chối chọn nhanh; khóa i18n trong `adminOps.storeReview.presets`.
const REJECT_PRESETS = [
  "address",
  "taxInfo",
  "identity",
  "description",
  "duplicate",
] as const

function InfoCard({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle?: string
  children: ReactNode
}) {
  return (
    <section className={cn(cardClass, "border-[#ddd5cb] bg-[#f3efe9] p-5")}>
      <h2 className="text-base font-bold text-[#252821]">{title}</h2>
      {subtitle && <p className="mt-0.5 text-xs text-[#6b6863]">{subtitle}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

function InfoRows({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="divide-y divide-[#e6ddd2] text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-6 py-2">
          <dt className="text-[#6b6863]">{label}</dt>
          <dd className="text-right font-semibold text-[#252821]">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function RejectPanel({
  store,
  focusRef,
  onSubmit,
}: {
  store: StoreDetail
  focusRef: React.RefObject<HTMLButtonElement | null>
  onSubmit: (reason: string) => void
}) {
  const t = useTranslations("adminOps.storeReview")
  const tc = useTranslations("adminOps.common")
  const presetId = useId()
  const noteId = useId()
  const max = admin.storesRejectAdminStoreBodyReasonMax
  const schema = z
    .object({ preset: z.string(), note: z.string() })
    .superRefine((value, ctx) => {
      const reason = buildReason(value.preset, value.note)
      if (!reason || !admin.storesRejectAdminStoreBodyReasonRegExp.test(reason))
        ctx.addIssue({
          code: "custom",
          path: ["preset"],
          message: tc("reasonRequired"),
        })
      if (reason.length > max)
        ctx.addIssue({
          code: "custom",
          path: ["note"],
          message: tc("reasonTooLong", { max }),
        })
    })
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { preset: "", note: "" },
  })
  const errors = form.formState.errors

  return (
    <InfoCard title={t("reject.title")} subtitle={t("reject.subtitle")}>
      <form
        method="post"
        noValidate
        className="grid gap-3"
        onSubmit={form.handleSubmit((value) =>
          onSubmit(buildReason(value.preset, value.note))
        )}
      >
        <label htmlFor={presetId} className="text-sm font-medium">
          {tc("reason")} <span className="text-[#b42318]">*</span>
        </label>
        <Controller
          control={form.control}
          name="preset"
          render={({ field }) => (
            // Ref tới nút kích hoạt để form và nút "Từ chối" phía trên có thể
            // focus vào ô chọn lý do.
            <AnhaSelect
              ref={(trigger) => {
                field.ref(trigger)
                focusRef.current = trigger
              }}
              id={presetId}
              className={fieldClass}
              aria-invalid={Boolean(errors.preset)}
              placeholder={t("reject.choose")}
              value={field.value}
              onValueChange={field.onChange}
              options={REJECT_PRESETS.map((preset) => ({
                value: t(`presets.${preset}`),
                label: t(`presets.${preset}`),
              }))}
            />
          )}
        />
        <label htmlFor={noteId} className="sr-only">
          {t("reject.note")}
        </label>
        <textarea
          id={noteId}
          rows={4}
          maxLength={max}
          placeholder={t("reject.notePlaceholder")}
          className={cn(fieldClass, "h-auto py-3")}
          aria-invalid={Boolean(errors.note)}
          {...form.register("note")}
        />
        {(errors.preset ?? errors.note) && (
          <p className="text-xs text-[#b42318]">
            {errors.preset?.message ?? errors.note?.message}
          </p>
        )}
        <button
          type="submit"
          className={cn(pillDanger, "h-10 justify-self-end")}
          disabled={store.verificationStatus !== "ChoDuyet"}
        >
          {t("actions.reject")}
        </button>
      </form>
    </InfoCard>
  )
}

type PendingAction =
  | { kind: "approve" }
  | { kind: "reject"; reason: string }
  | { kind: "lock" }
  | { kind: "unlock" }

export function StoreReview({ storeId }: { storeId: string }) {
  const t = useTranslations("adminOps.storeReview")
  const ts = useTranslations("adminOps.stores")
  const tc = useTranslations("adminOps.common")
  const locale = useLocale()
  const queryClient = useQueryClient()
  const detail = useStoresGetAdminStore(storeId)
  const [pending, setPending] = useState<PendingAction>()
  const rejectFocus = useRef<HTMLButtonElement | null>(null)

  const callbacks = (message: string) => ({
    onSuccess: async () => {
      toast.success(message)
      setPending(undefined)
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: getStoresListAdminStoresQueryKey(),
        }),
        queryClient.invalidateQueries({
          queryKey: getStoresGetAdminStoreQueryKey(storeId),
        }),
      ])
    },
    onError: (error: unknown) =>
      toast.error(tc(`actionError.${getApiErrorKind(error)}`)),
  })
  const approve = useStoresApproveAdminStore({
    mutation: callbacks(t("toast.approve")),
  })
  const reject = useStoresRejectAdminStore({
    mutation: callbacks(t("toast.reject")),
  })
  const lock = useStoresLockAdminStore({ mutation: callbacks(t("toast.lock")) })
  const unlock = useStoresUnlockAdminStore({
    mutation: callbacks(ts("toast.unlock")),
  })
  const busy =
    approve.isPending || reject.isPending || lock.isPending || unlock.isPending

  if (detail.isPending)
    return (
      <div className={cardClass}>
        <OpsLoading label={t("loading")} />
      </div>
    )
  if (detail.isError)
    return (
      <div className="space-y-4">
        <Link href="/stores" className="text-sm text-[#247456] hover:underline">
          ← {t("back")}
        </Link>
        <OpsError error={detail.error} onRetry={() => void detail.refetch()} />
      </div>
    )

  const store = detail.data
  const badge = getStoreBadge(store)
  const actions = getStoreActions(store)
  const verification = store.verification

  return (
    <section className="space-y-6">
      <nav aria-label={t("breadcrumb")} className="text-xs text-[#6b6863]">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link href="/stores" className="hover:text-[#247456]">
              {ts("title")}
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li>{ts(`badge.${badge}`)}</li>
          <li aria-hidden>/</li>
          <li aria-current="page" className="font-semibold text-[#252821]">
            {store.name}
          </li>
        </ol>
      </nav>

      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <OpsAvatar name={store.name} image={store.image} size={64} />
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-[36px] leading-tight font-bold text-[#252821]">
                {store.name}
              </h1>
              <OpsBadge tone={STORE_BADGE_TONE[badge]}>
                {ts(`badge.${badge}`)}
              </OpsBadge>
            </div>
            <p className="mt-1 text-sm text-[#6b6863]">
              {verification.submittedAt
                ? t("submittedAt", {
                    time: formatDateTime(verification.submittedAt, locale),
                  })
                : t("notSubmitted")}
              {store.code && ` · ${store.code}`}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          {actions.includes("reject") && (
            <button
              type="button"
              className={pillDanger}
              disabled={busy}
              onClick={() => rejectFocus.current?.focus()}
            >
              {t("actions.reject")}
            </button>
          )}
          {actions.includes("approve") && (
            <button
              type="button"
              className={pillPrimary}
              disabled={busy}
              onClick={() => setPending({ kind: "approve" })}
            >
              {t("actions.approve")}
            </button>
          )}
          {actions.includes("lock") && (
            <button
              type="button"
              className={pillDanger}
              disabled={busy}
              onClick={() => setPending({ kind: "lock" })}
            >
              {t("actions.lock")}
            </button>
          )}
          {actions.includes("unlock") && (
            <button
              type="button"
              className={pillPrimary}
              disabled={busy}
              onClick={() => setPending({ kind: "unlock" })}
            >
              {ts("actions.unlock")}
            </button>
          )}
        </div>
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          {store.infoChange && (
            <InfoChangeCard
              storeId={storeId}
              storeName={store.name}
              change={store.infoChange}
            />
          )}
          <InfoCard title={t("storeInfo.title")}>
            <InfoRows
              rows={[
                [t("storeInfo.name"), store.name],
                [t("storeInfo.code"), store.code ?? ts("noCode")],
                [t("storeInfo.phone"), maskPhone(store.phone)],
                [
                  t("storeInfo.address"),
                  [store.address, store.ward, store.province]
                    .filter(Boolean)
                    .join(", "),
                ],
                [t("storeInfo.openedOn"), formatDate(store.openedOn, locale)],
                [t("storeInfo.createdAt"), formatDate(store.createdAt, locale)],
              ]}
            />
            <div className="mt-3 text-sm">
              <p className="text-[#6b6863]">{t("storeInfo.description")}</p>
              <p className="mt-1 whitespace-pre-wrap text-[#252821]">
                {store.description || "—"}
              </p>
            </div>
          </InfoCard>

          <InfoCard title={t("taxInfo.title")}>
            <InfoRows
              rows={[
                [t("taxInfo.type"), verification.taxType ?? "—"],
                [t("taxInfo.code"), verification.taxCode ?? "—"],
                [t("taxInfo.company"), verification.companyName ?? "—"],
              ]}
            />
          </InfoCard>

          <InfoCard
            title={t("identity.title")}
            subtitle={t("identity.subtitle")}
          >
            <StoreIdentity verification={verification} />
          </InfoCard>

          <InfoCard title={t("owner.title")} subtitle={t("owner.subtitle")}>
            <InfoRows
              rows={[
                [t("owner.name"), store.sellerName],
                [t("owner.sellerId"), store.sellerId],
              ]}
            />
          </InfoCard>
        </div>

        <aside className="space-y-5">
          {actions.includes("reject") && (
            <RejectPanel
              store={store}
              focusRef={rejectFocus}
              onSubmit={(reason) => setPending({ kind: "reject", reason })}
            />
          )}
          {verification.rejectionReason && (
            <InfoCard title={t("rejectionReason")}>
              <p className="text-sm whitespace-pre-wrap">
                {verification.rejectionReason}
              </p>
            </InfoCard>
          )}
          <InfoCard title={t("history.title")}>
            <ol className="space-y-3 text-sm">
              {(
                [
                  ["submitted", verification.submittedAt],
                  ["reviewed", verification.reviewedAt],
                  ["updated", store.updatedAt],
                ] as const
              )
                .filter(([, time]) => Boolean(time))
                .map(([key, time]) => (
                  <li key={key} className="flex gap-3">
                    <span
                      aria-hidden
                      className="mt-1.5 size-2 shrink-0 rounded-full bg-[#c9bfb2]"
                    />
                    <div>
                      <p className="text-[#252821]">{t(`history.${key}`)}</p>
                      <p className="text-xs text-[#6b6863]">
                        {formatDateTime(time, locale)}
                      </p>
                    </div>
                  </li>
                ))}
            </ol>
          </InfoCard>
        </aside>
      </div>

      <ConfirmDialog
        open={pending?.kind === "approve"}
        title={t("approveDialog.title")}
        description={t("approveDialog.description", { name: store.name })}
        confirmLabel={t("actions.approve")}
        pending={approve.isPending}
        onOpenChange={(open) => !open && setPending(undefined)}
        onConfirm={() => approve.mutate({ storeId })}
      />
      <ConfirmDialog
        open={pending?.kind === "reject"}
        title={t("rejectDialog.title")}
        description={t("rejectDialog.description", {
          reason: pending?.kind === "reject" ? pending.reason : "",
        })}
        confirmLabel={t("actions.reject")}
        pending={reject.isPending}
        onOpenChange={(open) => !open && setPending(undefined)}
        onConfirm={() => {
          if (pending?.kind === "reject")
            reject.mutate({ storeId, data: { reason: pending.reason } })
        }}
      />
      <ReasonDialog
        key={pending?.kind === "lock" ? "lock-open" : "lock-closed"}
        open={pending?.kind === "lock"}
        title={t("lockDialog.title")}
        description={t("lockDialog.description", { name: store.name })}
        notice={t("lockDialog.notice")}
        confirmLabel={t("actions.lock")}
        maxLength={admin.storesLockAdminStoreBodyReasonMax}
        pattern={admin.storesLockAdminStoreBodyReasonRegExp}
        pending={lock.isPending}
        onOpenChange={(open) => !open && setPending(undefined)}
        onConfirm={(reason) => lock.mutate({ storeId, data: { reason } })}
      />
      <ConfirmDialog
        open={pending?.kind === "unlock"}
        title={ts("unlockDialog.title")}
        description={ts("unlockDialog.description", { name: store.name })}
        confirmLabel={ts("actions.unlock")}
        pending={unlock.isPending}
        onOpenChange={(open) => !open && setPending(undefined)}
        onConfirm={() => unlock.mutate({ storeId })}
      />
    </section>
  )
}
