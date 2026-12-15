"use client"

import {
  getCasesListAdminCasesQueryOptions,
  useCasesGetAdminCase,
  useCasesListAdminCases,
} from "@shared/api-client/admin"
import { useQueries } from "@tanstack/react-query"
import { ArrowRight } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import { useSearchParams } from "next/navigation"
import { useReducer } from "react"

import { Link, usePathname, useRouter } from "@/i18n/navigation"

import { CaseDecisionPanel } from "./case-decision-form"
import {
  CaseEvidenceSection,
  CaseStatusBadge,
  CaseSubjectText,
  ReturnRequestBlock,
} from "./case-parts"
import {
  FilterChip,
  PageHeading,
  Pager,
  QueryState,
  tableHeadClass,
} from "./monitor-ui"
import {
  CASE_TABS,
  caseHref,
  caseTabParams,
  currentCursor,
  cursorReducer,
  initialCursorState,
  parseCaseTab,
  type CaseTab,
} from "./monitor-utils"

const PAGE_SIZE = 20

export function CasesScreen() {
  const t = useTranslations("adminMonitor.cases")
  const format = useFormatter()
  const searchParams = useSearchParams()
  const pathname = usePathname()
  const router = useRouter()
  const tab = parseCaseTab(searchParams.get("tab"))
  const selected = searchParams.get("selected") ?? undefined
  const [cursorState, dispatch] = useReducer(cursorReducer, initialCursorState)

  // Tab và hồ sơ đang xem nằm trên URL để chia sẻ/quay lại được.
  const updateUrl = (next: { tab?: CaseTab; selected?: string | null }) => {
    const params = new URLSearchParams(searchParams.toString())
    if (next.tab) params.set("tab", next.tab)
    if (next.selected === null) params.delete("selected")
    else if (next.selected) params.set("selected", next.selected)
    const query = params.toString()
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    })
  }

  const list = useCasesListAdminCases({
    limit: PAGE_SIZE,
    cursor: currentCursor(cursorState),
    ...caseTabParams(tab),
  })
  // Số lượng mỗi tab lấy từ `total` của chính API danh sách (limit 1).
  const counts = useQueries({
    queries: CASE_TABS.map((item) =>
      getCasesListAdminCasesQueryOptions({ limit: 1, ...caseTabParams(item) })
    ),
  })

  const items = list.data?.items ?? []
  const page = cursorState.stack.length

  return (
    <div className="space-y-6">
      <PageHeading title={t("title")} description={t("description")} />

      <div
        role="group"
        aria-label={t("tabsLabel")}
        className="flex flex-wrap gap-2"
      >
        {CASE_TABS.map((item, index) => (
          <FilterChip
            key={item}
            active={tab === item}
            count={counts[index]?.data?.total}
            onClick={() => {
              dispatch({ type: "reset" })
              updateUrl({ tab: item, selected: null })
            }}
          >
            {t(`tabs.${item}`)}
          </FilterChip>
        ))}
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-4">
          <div className="overflow-hidden rounded-lg border border-[#ddd5cb] bg-white">
            <QueryState
              isPending={list.isPending}
              error={list.error}
              isEmpty={!items.length}
              emptyText={t("empty")}
              onRetry={() => void list.refetch()}
            >
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className={tableHeadClass}>
                    <tr>
                      <th scope="col" className="px-4 py-3">
                        {t("columns.id")}
                      </th>
                      <th scope="col" className="px-4 py-3">
                        {t("columns.requester")}
                      </th>
                      <th scope="col" className="px-4 py-3">
                        {t("columns.subject")}
                      </th>
                      <th scope="col" className="px-4 py-3 text-right">
                        {t("columns.evidence")}
                      </th>
                      <th scope="col" className="px-4 py-3">
                        {t("columns.status")}
                      </th>
                      <th scope="col" className="px-4 py-3">
                        {t("columns.createdAt")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => {
                      const active = item.caseId === selected
                      return (
                        <tr
                          key={item.caseId}
                          aria-selected={active}
                          onClick={() => updateUrl({ selected: item.caseId })}
                          className={`cursor-pointer border-t border-[#ece5dc] transition-colors ${
                            active ? "bg-[#e8f3ee]" : "hover:bg-[#fbf8f3]"
                          }`}
                        >
                          <td className="px-4 py-3">
                            <Link
                              href={caseHref(item.caseId)}
                              onClick={(event) => event.stopPropagation()}
                              className="font-semibold break-all text-[#247456] hover:underline"
                            >
                              {item.caseId}
                            </Link>
                            <p className="text-xs text-[#6b6863]">
                              {t(`kinds.${item.kind}`)}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-[#252821]">
                            {item.requesterName}
                          </td>
                          <td className="px-4 py-3 text-[#252821]">
                            <CaseSubjectText record={item} />
                          </td>
                          <td className="px-4 py-3 text-right text-[#252821] tabular-nums">
                            {item.evidenceCount}
                          </td>
                          <td className="px-4 py-3">
                            <CaseStatusBadge status={item.status} />
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-[#6b6863]">
                            {format.dateTime(new Date(item.createdAt), {
                              dateStyle: "short",
                              timeStyle: "short",
                            })}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </QueryState>
          </div>
          <Pager
            hasPrev={page > 1}
            hasNext={Boolean(list.data?.nextCursor)}
            disabled={list.isFetching}
            onPrev={() => dispatch({ type: "prev" })}
            onNext={() => {
              const cursor = list.data?.nextCursor
              if (cursor) dispatch({ type: "next", cursor })
            }}
            summary={
              list.data
                ? t("summary", { page, total: list.data.total })
                : undefined
            }
          />
        </div>

        <aside aria-label={t("previewLabel")}>
          {selected ? (
            <CasePreview
              key={selected}
              caseId={selected}
              onClose={() => updateUrl({ selected: null })}
            />
          ) : (
            <div className="rounded-lg border border-dashed border-[#ddd5cb] bg-[#f3efe9] p-6 text-center text-sm text-[#6b6863]">
              {t("selectHint")}
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}

function CasePreview({
  caseId,
  onClose,
}: {
  caseId: string
  onClose: () => void
}) {
  const t = useTranslations("adminMonitor.cases")
  const tc = useTranslations("adminMonitor.case")
  const td = useTranslations("adminMonitor.dispute")
  const format = useFormatter()
  const detail = useCasesGetAdminCase(encodeURIComponent(caseId))
  const record = detail.data

  return (
    <section className="space-y-4 rounded-lg border border-[#ddd5cb] bg-[#f3efe9] p-5">
      <QueryState
        isPending={detail.isPending}
        error={detail.error}
        notFoundText={tc("notFound")}
        onRetry={() => void detail.refetch()}
      >
        {record && (
          <>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-lg font-bold break-all text-[#252821]">
                  {record.caseId}
                </h2>
                <p className="text-xs text-[#6b6863]">
                  {t(`kinds.${record.kind}`)} ·{" "}
                  {format.dateTime(new Date(record.createdAt), {
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
                </p>
              </div>
              <CaseStatusBadge status={record.status} />
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-y border-[#ddd5cb] py-3 text-sm">
              <dt className="text-[#6b6863]">{tc("requester")}</dt>
              <dd className="text-right font-medium">{record.requesterName}</dd>
              <dt className="text-[#6b6863]">{tc("subject")}</dt>
              <dd className="text-right font-medium">
                <CaseSubjectText record={record} />
              </dd>
            </dl>
            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold">{tc("content")}</h3>
              <p className="text-sm whitespace-pre-wrap text-[#252821]">
                {record.content || "—"}
              </p>
            </div>
            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold">
                {tc("evidenceCount", { count: record.evidenceCount })}
              </h3>
              <CaseEvidenceSection
                entries={record.evidenceEntries}
                legacyEvidence={record.evidence}
              />
            </div>
            {record.returnRequest && (
              <div className="space-y-1.5">
                <h3 className="text-sm font-semibold">{td("title")}</h3>
                <ReturnRequestBlock request={record.returnRequest} />
              </div>
            )}
            <CaseDecisionPanel record={record} compact />
          </>
        )}
      </QueryState>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ddd5cb] pt-3 text-sm">
        <button
          type="button"
          onClick={onClose}
          className="text-[#6b6863] hover:underline"
        >
          {t("closePreview")}
        </button>
        <Link
          href={caseHref(caseId)}
          className="inline-flex items-center gap-1 font-semibold text-[#247456] hover:underline"
        >
          {t("openDetail")}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </section>
  )
}
