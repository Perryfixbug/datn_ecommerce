"use client"

import { useCaseHistoryListCaseHistory } from "@shared/api-client/admin"
import * as admin from "@shared/api-contract/admin"
import { Search } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import { useSearchParams } from "next/navigation"
import { useReducer, useState } from "react"

import { Link, usePathname, useRouter } from "@/i18n/navigation"

import { useActionLabel } from "./case-parts"
import {
  PageHeading,
  Pager,
  QueryState,
  fieldClass,
  primaryButton,
  tableHeadClass,
} from "./monitor-ui"
import {
  caseHref,
  currentCursor,
  cursorReducer,
  initialCursorState,
} from "./monitor-utils"

const PAGE_SIZE = 20

export function CaseHistoryScreen() {
  const t = useTranslations("adminMonitor.history")
  const format = useFormatter()
  const actionLabel = useActionLabel()
  const searchParams = useSearchParams()
  const pathname = usePathname()
  const router = useRouter()
  const caseIdParam = searchParams.get("caseId")?.trim() ?? ""
  const caseId = admin.caseHistoryListCaseHistoryQueryCaseIdRegExp.test(
    caseIdParam
  )
    ? caseIdParam
    : ""
  const [draft, setDraft] = useState(caseIdParam)
  const [fieldError, setFieldError] = useState<string>()
  const [cursorState, dispatch] = useReducer(cursorReducer, initialCursorState)

  const history = useCaseHistoryListCaseHistory(
    { caseId, limit: PAGE_SIZE, cursor: currentCursor(cursorState) },
    { query: { enabled: Boolean(caseId) } }
  )
  const items = history.data?.items ?? []
  const page = cursorState.stack.length

  return (
    <div className="space-y-6">
      <PageHeading title={t("title")} description={t("description")} />

      <form
        role="search"
        noValidate
        className="flex flex-wrap items-start gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          const value = draft.trim()
          if (!admin.caseHistoryListCaseHistoryQueryCaseIdRegExp.test(value)) {
            setFieldError(t("invalidId"))
            return
          }
          setFieldError(undefined)
          dispatch({ type: "reset" })
          router.replace(
            `${pathname}?${new URLSearchParams({ caseId: value })}`,
            { scroll: false }
          )
        }}
      >
        <div className="grid min-w-[260px] flex-1 gap-1">
          <label htmlFor="admin-monitor-history-case" className="sr-only">
            {t("caseIdLabel")}
          </label>
          <input
            id="admin-monitor-history-case"
            className={fieldClass}
            value={draft}
            maxLength={60}
            placeholder={t("placeholder")}
            aria-invalid={Boolean(fieldError)}
            aria-describedby="admin-monitor-history-hint"
            onChange={(event) => setDraft(event.target.value)}
          />
          <p
            id="admin-monitor-history-hint"
            className={`text-xs ${fieldError ? "text-[#b42318]" : "text-[#6b6863]"}`}
          >
            {fieldError ?? t("hint")}
          </p>
        </div>
        <button type="submit" className={`${primaryButton} gap-2`}>
          <Search className="size-4" aria-hidden />
          {t("search")}
        </button>
      </form>

      <div className="overflow-hidden rounded-lg border border-[#ddd5cb] bg-white">
        {!caseId ? (
          <p className="px-4 py-10 text-center text-sm text-[#6b6863]">
            {t("prompt")}
          </p>
        ) : (
          <QueryState
            isPending={history.isPending}
            error={history.error}
            isEmpty={!items.length}
            emptyText={t("empty")}
            onRetry={() => void history.refetch()}
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className={tableHeadClass}>
                  <tr>
                    <th scope="col" className="px-4 py-3">
                      {t("columns.time")}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {t("columns.actor")}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {t("columns.action")}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {t("columns.case")}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {t("columns.note")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr
                      key={item.historyId}
                      className="border-t border-[#ece5dc] align-top"
                    >
                      <td className="px-4 py-3 whitespace-nowrap text-[#6b6863]">
                        {format.dateTime(new Date(item.createdAt), {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                      </td>
                      <td className="px-4 py-3 text-[#252821]">
                        {t("actor", { id: item.actorId })}
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#252821]">
                        {actionLabel(item.action)}
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          href={caseHref(caseId)}
                          className="font-semibold break-all text-[#247456] hover:underline"
                        >
                          {caseId}
                        </Link>
                      </td>
                      <td className="max-w-[320px] px-4 py-3 whitespace-pre-wrap text-[#252821]">
                        {item.reason ?? "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </QueryState>
        )}
      </div>

      {caseId && (
        <Pager
          hasPrev={page > 1}
          hasNext={Boolean(history.data?.nextCursor)}
          disabled={history.isFetching}
          onPrev={() => dispatch({ type: "prev" })}
          onNext={() => {
            const cursor = history.data?.nextCursor
            if (cursor) dispatch({ type: "next", cursor })
          }}
          summary={t("page", { page })}
        />
      )}
    </div>
  )
}
