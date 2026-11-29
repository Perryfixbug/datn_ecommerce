"use client"

import { useInfiniteQuery } from "@tanstack/react-query"
import {
  getShopSupportCasesListSupportCasesQueryKey,
  shopSupportCasesListSupportCases,
} from "@shared/api-client/shop"
import { LifeBuoy, Plus } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useState } from "react"

import { BackLink } from "@/components/commerce/commerce-ui"
import { Link } from "@/i18n/navigation"

import { caseHref } from "./engage-helpers"
import {
  engageField,
  engageOutline,
  formatDate,
  QueryStatus,
} from "./engage-ui"
import {
  CASE_KINDS,
  CASE_STATUSES,
  type CaseKind,
  type CaseStatus,
} from "./support-labels"

const PAGE_SIZE = 20

/** Danh sách hồ sơ của người mua: khiếu nại, báo cáo sản phẩm, tranh chấp hoàn hàng. */
export function SupportCaseList() {
  const t = useTranslations("engage.support")
  const locale = useLocale()
  const [kind, setKind] = useState<CaseKind>()
  const [status, setStatus] = useState<CaseStatus>()
  const filter = { ...(kind ? { kind } : {}), ...(status ? { status } : {}) }
  const list = useInfiniteQuery({
    queryKey: [
      ...getShopSupportCasesListSupportCasesQueryKey(filter),
      "infinite",
    ],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      shopSupportCasesListSupportCases(
        {
          limit: PAGE_SIZE,
          ...filter,
          ...(pageParam ? { cursor: pageParam } : {}),
        },
        undefined,
        signal
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    retry: false,
  })
  const items = list.data?.pages.flatMap((page) => page.items) ?? []
  const total = list.data?.pages[0]?.total

  return (
    <section className="anha-shop-width min-h-[480px] space-y-5 py-8 text-[#252821]">
      <BackLink href="/orders">{t("backOrders")}</BackLink>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
          {t("title")}
        </h1>
        <Link href="/support/new" className={engageOutline}>
          <Plus size={14} aria-hidden />
          {t("newComplaint")}
        </Link>
      </div>
      <p className="text-sm text-[#6b6863]">{t("intro")}</p>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs">
          {t("kindFilter")}
          <select
            value={kind ?? ""}
            className={`${engageField} h-9 w-auto py-1 text-xs`}
            onChange={(event) =>
              setKind((event.target.value || undefined) as CaseKind | undefined)
            }
          >
            <option value="">{t("allKinds")}</option>
            {Object.values(CASE_KINDS).map((value) => (
              <option key={value} value={value}>
                {t(`kinds.${value}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-xs">
          {t("statusFilter")}
          <select
            value={status ?? ""}
            className={`${engageField} h-9 w-auto py-1 text-xs`}
            onChange={(event) =>
              setStatus(
                (event.target.value || undefined) as CaseStatus | undefined
              )
            }
          >
            <option value="">{t("allStatuses")}</option>
            {Object.values(CASE_STATUSES).map((value) => (
              <option key={value} value={value}>
                {t(`statuses.${value}`)}
              </option>
            ))}
          </select>
        </label>
        {total !== undefined && (
          <span className="text-xs text-[#6b6863]">
            {t("total", { count: total })}
          </span>
        )}
      </div>
      <QueryStatus
        isPending={list.isPending}
        error={list.error}
        loading={t("loading")}
        retry={() => void list.refetch()}
      />
      {list.isSuccess && !items.length && (
        <div className="grid place-items-center gap-2 rounded-md bg-[#f3efe9] p-10 text-center">
          <LifeBuoy size={20} aria-hidden className="text-[#247456]" />
          <p className="text-sm text-[#6b6863]">
            {kind || status ? t("emptyFiltered") : t("empty")}
          </p>
        </div>
      )}
      {items.length > 0 && (
        <ul className="divide-y divide-[#ddd5cb] rounded-md border border-[#d8ccbe] bg-[#fbf8f3]">
          {items.map((item) => {
            const subject =
              item.subject.productName ??
              item.subject.orderCode ??
              item.subject.storeName
            return (
              <li key={item.caseId}>
                <Link
                  href={caseHref(item.caseId)}
                  className="grid gap-1 px-4 py-4 hover:bg-[#f3efe9] sm:grid-cols-[1fr_auto] sm:items-center"
                >
                  <span className="min-w-0">
                    <span className="text-[11px] font-semibold tracking-wide text-[#247456] uppercase">
                      {t(`kinds.${item.kind}`)}
                    </span>
                    <strong className="block truncate text-sm">
                      {subject ?? item.caseId}
                    </strong>
                    {item.subject.storeName &&
                      subject !== item.subject.storeName && (
                        <span className="block text-xs text-[#6b6863]">
                          {item.subject.storeName}
                        </span>
                      )}
                  </span>
                  <span className="flex items-center gap-3 text-xs text-[#6b6863]">
                    <time dateTime={item.createdAt}>
                      {formatDate(item.createdAt, locale)}
                    </time>
                    <StatusBadge status={item.status} />
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
      {list.hasNextPage && (
        <div className="flex justify-center">
          <button
            type="button"
            className={engageOutline}
            disabled={list.isFetchingNextPage}
            onClick={() => void list.fetchNextPage()}
          >
            {list.isFetchingNextPage ? t("loadingMore") : t("loadMore")}
          </button>
        </div>
      )}
    </section>
  )
}

export function StatusBadge({ status }: { status: CaseStatus }) {
  const t = useTranslations("engage.support")
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
        status === "ChoXuLy"
          ? "bg-[#fbeed5] text-[#8a5a00]"
          : "bg-[#e3efe8] text-[#247456]"
      }`}
    >
      {t(`statuses.${status}`)}
    </span>
  )
}
