"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import {
  casesResolveAdminCase,
  reportsResolveAdminReport,
  returnDisputesDecideReturnDispute,
  type CasesGetAdminCaseQueryResult,
  type ReturnDisputesDecideReturnDisputeMutationResult,
} from "@shared/api-client/admin"
import * as admin from "@shared/api-contract/admin"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@shared/ui/components/alert-dialog"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useId, useMemo, useState } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import { z } from "zod"

import { CaseResultBox, DisputeDecisionSummary } from "./case-parts"
import { primaryButton } from "./monitor-ui"
import {
  CASE_OUTCOMES,
  classifyError,
  getFieldErrors,
  isCaseQueryKey,
  reportIdOf,
  type CaseKind,
} from "./monitor-utils"

type CaseDetail = CasesGetAdminCaseQueryResult
type DisputeResult = ReturnDisputesDecideReturnDisputeMutationResult

// Giới hạn căn cứ lấy từ hợp đồng sinh từ TypeSpec của từng API phân xử.
const REASON_RULES: Record<CaseKind, { max: number; pattern: RegExp }> = {
  complaint: {
    max: admin.casesResolveAdminCaseBodyReasonMax,
    pattern: admin.casesResolveAdminCaseBodyReasonRegExp,
  },
  report: {
    max: admin.reportsResolveAdminReportBodyReasonMax,
    pattern: admin.reportsResolveAdminReportBodyReasonRegExp,
  },
  dispute: {
    max: admin.returnDisputesDecideReturnDisputeBodyReasonMax,
    pattern: admin.returnDisputesDecideReturnDisputeBodyReasonRegExp,
  },
}

type FormValues = { outcome: string; reason: string; lockProduct: boolean }

/**
 * Khung kết luận hồ sơ: form khi còn chờ xử lý, kết quả khi đã đóng. Giữ kết
 * quả A-033 vừa trả về để vẫn hiển thị sau khi chi tiết được tải lại.
 */
export function CaseDecisionPanel({
  record,
  compact = false,
}: {
  record: CaseDetail
  compact?: boolean
}) {
  const [disputeResult, setDisputeResult] = useState<DisputeResult>()
  if (record.status === "ChoXuLy" && !disputeResult)
    return (
      <CaseDecisionForm
        record={record}
        compact={compact}
        onDisputeDecided={setDisputeResult}
      />
    )
  return (
    <div className="grid gap-3">
      {disputeResult && <DisputeDecisionSummary result={disputeResult} />}
      {record.status === "DaXuLy" && (
        <CaseResultBox
          outcome={record.outcome}
          reason={record.reason}
          closedAt={record.closedAt}
        />
      )}
    </div>
  )
}

function CaseDecisionForm({
  record,
  compact = false,
  onDisputeDecided,
}: {
  record: CaseDetail
  compact?: boolean
  onDisputeDecided?: (result: DisputeResult) => void
}) {
  const t = useTranslations("adminMonitor.decision")
  const kind = record.kind
  const outcomes: readonly string[] = CASE_OUTCOMES[kind]
  const rules = REASON_RULES[kind]
  const queryClient = useQueryClient()
  const formId = useId()
  const [confirming, setConfirming] = useState<FormValues>()

  const schema = useMemo(
    () =>
      z.object({
        outcome: z
          .string()
          .refine((value) => outcomes.includes(value), t("outcomeRequired")),
        reason: z
          .string()
          .trim()
          .min(1, t("reasonRequired"))
          .max(rules.max, t("reasonTooLong", { max: rules.max }))
          .regex(rules.pattern, t("reasonRequired")),
        lockProduct: z.boolean(),
      }),
    [outcomes, rules, t]
  )

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { outcome: "", reason: "", lockProduct: false },
  })
  const outcome = form.watch("outcome")
  const reasonLength = form.watch("reason").length

  const decide = useMutation({
    mutationFn: (values: FormValues): Promise<unknown> => {
      const reason = values.reason.trim()
      if (kind === "report")
        return reportsResolveAdminReport(reportIdOf(record.caseId), {
          outcome: values.outcome as "ViPham" | "KhongViPham",
          reason,
          ...(values.outcome === "ViPham" && values.lockProduct
            ? { lockProduct: true }
            : {}),
        })
      if (kind === "dispute")
        return returnDisputesDecideReturnDispute(
          encodeURIComponent(record.caseId),
          {
            outcome: values.outcome as "NguoiMuaThang" | "NguoiBanThang",
            reason,
          }
        )
      return casesResolveAdminCase(encodeURIComponent(record.caseId), {
        outcome: values.outcome as "ChapNhan" | "TuChoi",
        reason,
      })
    },
    onSuccess: async (result) => {
      setConfirming(undefined)
      toast.success(t("success"))
      form.reset()
      if (kind === "dispute") onDisputeDecided?.(result as DisputeResult)
      await queryClient.invalidateQueries({
        predicate: (query) => isCaseQueryKey(query.queryKey),
      })
    },
    onError: async (error) => {
      setConfirming(undefined)
      const fields = getFieldErrors(error)
      if (fields.reason)
        form.setError("reason", { type: "server", message: fields.reason })
      if (fields.outcome)
        form.setError("outcome", { type: "server", message: fields.outcome })
      const failure = classifyError(error)
      toast.error(
        failure === "conflict"
          ? t("conflict")
          : failure === "forbidden"
            ? t("forbidden")
            : failure === "notOpen"
              ? t("notFound")
              : t("failed")
      )
      if (failure === "conflict")
        await queryClient.invalidateQueries({
          predicate: (query) => isCaseQueryKey(query.queryKey),
        })
    },
  })

  const errors = form.formState.errors
  const pending = decide.isPending

  return (
    <form
      method="post"
      noValidate
      className="grid gap-4"
      onSubmit={form.handleSubmit((values) => setConfirming(values))}
    >
      <fieldset className="grid gap-2" disabled={pending}>
        <legend
          id={`${formId}-outcome`}
          className="mb-2 text-sm font-semibold text-[#252821]"
        >
          {t("outcome")} <span className="text-[#b42318]">*</span>
        </legend>
        <div
          role="radiogroup"
          aria-labelledby={`${formId}-outcome`}
          aria-invalid={Boolean(errors.outcome)}
          className={`grid gap-2 ${compact ? "" : "sm:grid-cols-2"}`}
        >
          {outcomes.map((value) => {
            const checked = outcome === value
            return (
              <label
                key={value}
                className={`flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-3 text-sm transition-colors ${
                  checked
                    ? "border-[#65be9c] bg-[#e8f3ee]"
                    : "border-[#ddd5cb] bg-white hover:bg-[#fbf8f3]"
                }`}
              >
                <input
                  type="radio"
                  value={value}
                  className="mt-0.5 accent-[#247456]"
                  {...form.register("outcome")}
                />
                <span>
                  <span className="block font-semibold text-[#252821]">
                    {t(`outcomes.${value}.label`)}
                  </span>
                  <span className="block text-xs text-[#6b6863]">
                    {t(`outcomes.${value}.hint`)}
                  </span>
                </span>
              </label>
            )
          })}
        </div>
        {errors.outcome && (
          <p className="text-xs text-[#b42318]">{errors.outcome.message}</p>
        )}
      </fieldset>

      {kind === "report" && outcome === "ViPham" && record.productId && (
        <label className="flex items-center gap-2 text-sm text-[#252821]">
          <input
            type="checkbox"
            className="size-4 accent-[#247456]"
            disabled={pending}
            {...form.register("lockProduct")}
          />
          {t("lockProduct")}
        </label>
      )}

      <div className="grid gap-1.5">
        <label
          htmlFor={`${formId}-reason`}
          className="text-sm font-semibold text-[#252821]"
        >
          {t("reason")} <span className="text-[#b42318]">*</span>
        </label>
        <textarea
          id={`${formId}-reason`}
          rows={compact ? 3 : 4}
          maxLength={rules.max}
          disabled={pending}
          aria-invalid={Boolean(errors.reason)}
          aria-describedby={`${formId}-reason-hint`}
          placeholder={t("reasonPlaceholder")}
          className="w-full rounded-lg border border-[#ddd5cb] bg-white px-3 py-2.5 text-sm text-[#252821] outline-none focus:border-[#65be9c] focus:ring-2 focus:ring-[#65be9c]/30 aria-invalid:border-[#b42318]"
          {...form.register("reason")}
        />
        <div
          id={`${formId}-reason-hint`}
          className="flex justify-between gap-3 text-xs"
        >
          <span className="text-[#b42318]">{errors.reason?.message}</span>
          <span className="text-[#6b6863]">
            {reasonLength}/{rules.max}
          </span>
        </div>
      </div>

      {kind === "dispute" && (
        <p className="rounded-lg bg-[#fbf0dc] px-4 py-3 text-xs text-[#a16207]">
          {t("noPartialRefund")}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#6b6863]">{t("notice")}</p>
        <button
          type="submit"
          className={`${primaryButton} ${compact ? "w-full" : ""}`}
          disabled={pending}
        >
          {pending ? t("submitting") : t("submit")}
        </button>
      </div>

      <AlertDialog
        open={Boolean(confirming)}
        onOpenChange={(open) => {
          if (!open && !pending) setConfirming(undefined)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("confirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirming
                ? t("confirmBody", {
                    caseId: record.caseId,
                    outcome: t(`outcomes.${confirming.outcome}.label`),
                  })
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>
              {t("cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={(event) => {
                event.preventDefault()
                if (confirming) decide.mutate(confirming)
              }}
            >
              {pending ? t("submitting") : t("confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  )
}
