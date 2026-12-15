"use client"

import { useCasesGetAdminCase } from "@shared/api-client/admin"
import * as admin from "@shared/api-contract/admin"
import { ChevronRight, History } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import type { ReactNode } from "react"

import { Link } from "@/i18n/navigation"

import { CaseDecisionPanel } from "./case-decision-form"
import {
  CaseEvidenceSection,
  CaseStatusBadge,
  CaseTimeline,
  ReturnRequestBlock,
} from "./case-parts"
import { MonitorCard, PageHeading, QueryState } from "./monitor-ui"

function InfoTile({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-lg border border-[#ddd5cb] bg-[#f3efe9] px-4 py-3">
      <dt className="text-xs text-[#6b6863]">{label}</dt>
      <dd className="mt-1 truncate text-base font-bold text-[#252821]">
        {value}
      </dd>
    </div>
  )
}

export function CaseDetailScreen({ caseId }: { caseId: string }) {
  const t = useTranslations("adminMonitor.case")
  const tl = useTranslations("adminMonitor.cases")
  const td = useTranslations("adminMonitor.dispute")
  const format = useFormatter()
  const valid = admin.casesGetAdminCasePathCaseIdRegExp.test(caseId)
  const detail = useCasesGetAdminCase(encodeURIComponent(caseId), {
    query: { enabled: valid },
  })
  const record = detail.data

  const breadcrumb = (
    <nav
      aria-label={t("breadcrumb")}
      className="flex flex-wrap items-center gap-1.5 text-xs text-[#6b6863]"
    >
      <Link href="/cases" className="hover:underline">
        {tl("title")}
      </Link>
      {record && (
        <>
          <ChevronRight className="size-3" aria-hidden />
          <Link
            href={`/cases?tab=${record.status === "DaXuLy" ? "closed" : record.kind}`}
            className="hover:underline"
          >
            {tl(`kinds.${record.kind}`)}
          </Link>
        </>
      )}
      <ChevronRight className="size-3" aria-hidden />
      <span
        aria-current="page"
        className="min-w-0 font-semibold break-all text-[#252821]"
      >
        {caseId}
      </span>
    </nav>
  )

  if (!valid)
    return (
      <div className="space-y-5">
        {breadcrumb}
        <p
          role="alert"
          className="rounded-lg border border-[#f3c7c1] bg-[#fde8e6] px-4 py-3 text-sm text-[#b42318]"
        >
          {t("invalidId")}
        </p>
      </div>
    )

  return (
    <div className="space-y-6">
      {breadcrumb}
      <QueryState
        isPending={detail.isPending}
        error={detail.error}
        notFoundText={t("notFound")}
        onRetry={() => void detail.refetch()}
      >
        {record && (
          <div className="space-y-6">
            <PageHeading
              title={
                <span className="inline-flex flex-wrap items-center gap-3">
                  <span className="min-w-0 break-all">
                    {t(`titles.${record.kind}`, { id: record.caseId })}
                  </span>
                  <CaseStatusBadge status={record.status} />
                </span>
              }
              description={t("submitted", {
                name: record.requesterName,
                date: format.dateTime(new Date(record.createdAt), {
                  dateStyle: "short",
                  timeStyle: "short",
                }),
              })}
              actions={
                <Link
                  href={`/case-history?caseId=${encodeURIComponent(record.caseId)}`}
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-[#d8ccbe] bg-white px-5 text-sm font-semibold text-[#252821] hover:bg-[#f3efe9]"
                >
                  <History className="size-4" aria-hidden />
                  {t("viewHistory")}
                </Link>
              }
            />

            <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <InfoTile label={t("order")} value={record.orderId ?? "—"} />
              <InfoTile
                label={t("store")}
                value={
                  record.storeId ? (
                    <Link
                      href={`/stores/${record.storeId}`}
                      className="text-[#247456] hover:underline"
                    >
                      {record.storeId}
                    </Link>
                  ) : (
                    "—"
                  )
                }
              />
              <InfoTile label={t("product")} value={record.productId ?? "—"} />
              <InfoTile
                label={t("handler")}
                value={
                  record.handlerId
                    ? t("actor", { id: record.handlerId })
                    : t("unassigned")
                }
              />
            </dl>

            <div className="grid items-start gap-5 lg:grid-cols-2">
              <MonitorCard>
                <div className="mb-3 flex items-center gap-3">
                  <span
                    aria-hidden
                    className="grid size-9 place-items-center rounded-full bg-[#e8f3ee] text-sm font-bold text-[#247456]"
                  >
                    {record.requesterName.trim().charAt(0).toUpperCase() || "?"}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[#252821]">
                      {record.requesterName}
                    </p>
                    <p className="text-xs text-[#6b6863]">
                      {t(`requesterRole.${record.kind}`)} ·{" "}
                      {format.dateTime(new Date(record.createdAt), {
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                    </p>
                  </div>
                </div>
                <h2 className="text-sm font-semibold text-[#252821]">
                  {t("content")}
                </h2>
                <p className="mt-1 text-sm whitespace-pre-wrap text-[#252821]">
                  {record.content || "—"}
                </p>
                <h2 className="mt-4 mb-1.5 text-sm font-semibold text-[#252821]">
                  {t("evidenceCount", { count: record.evidenceCount })}
                </h2>
                <CaseEvidenceSection
                  entries={record.evidenceEntries}
                  legacyEvidence={record.evidence}
                />
              </MonitorCard>

              <MonitorCard title={t("timeline")}>
                <CaseTimeline items={record.history} />
              </MonitorCard>
            </div>

            {record.returnRequest && (
              <MonitorCard title={td("title")}>
                <ReturnRequestBlock request={record.returnRequest} />
              </MonitorCard>
            )}

            <MonitorCard
              title={t(`decisionTitle.${record.kind}`)}
              description={t("decisionHint")}
            >
              <CaseDecisionPanel record={record} />
            </MonitorCard>
          </div>
        )}
      </QueryState>
    </div>
  )
}
