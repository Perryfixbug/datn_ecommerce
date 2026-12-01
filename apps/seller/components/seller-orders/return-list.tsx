"use client"

import { useSellerReturnsListSellerReturns } from "@shared/api-client/shop"
import { cn } from "@shared/ui/lib/utils"
import { keepPreviousData } from "@tanstack/react-query"
import { Eye, Search } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useState } from "react"

import { sellerHref } from "@/components/seller/seller-helpers"
import { SellerQueryError } from "@/components/seller/seller-query-state"
import {
  SellerBadge,
  SellerNotice,
  SellerPageHeader,
  sellerButton,
  sellerField,
} from "@/components/seller/seller-ui"
import { Link, useRouter } from "@/i18n/navigation"

import {
  RETURN_PAGE_SIZE,
  formatDateTime,
  formatVnd,
  isPastDeadline,
  returnListParams,
  returnListQuery,
  returnStatuses,
  type ReturnFilters,
  type SellerReturnSummary,
} from "./order-helpers"
import {
  CursorPager,
  LoadingCard,
  ReturnStatusBadge,
  StatusTabs,
} from "./order-ui"

/** Hạn đang chờ của phiếu: shop phản hồi hoặc người mua gửi hàng. */
function pendingDeadline(item: SellerReturnSummary) {
  if (item.status === "ChoNguoiBan")
    return { kind: "deadlineRespond", at: item.sellerResponseDeadlineAt }
  if (item.status === "ChoGuiTra" && item.buyerShipDeadlineAt)
    return { kind: "deadlineShip", at: item.buyerShipDeadlineAt }
  return null
}

/** Danh sách phiếu hoàn hàng của cửa hàng (S-029). */
export function ReturnList({
  storeId,
  filters,
}: {
  storeId: string
  filters: ReturnFilters
}) {
  const t = useTranslations("sellerOrders")
  const locale = useLocale()
  const router = useRouter()
  const [history, setHistory] = useState<(string | undefined)[]>([])
  // Mốc so sánh quá hạn lấy một lần khi gắn component (tránh gọi Date.now khi render).
  const [now] = useState(() => Date.now())

  const query = useSellerReturnsListSellerReturns(
    storeId,
    returnListParams(filters, RETURN_PAGE_SIZE),
    { query: { placeholderData: keepPreviousData } }
  )

  const navigate = (next: ReturnFilters) =>
    router.push({
      pathname: "/returns",
      query: returnListQuery(storeId, next),
    })
  const applyFilters = (patch: Partial<ReturnFilters>) => {
    setHistory([])
    navigate({ ...filters, ...patch, cursor: undefined })
  }

  const items = query.data?.items ?? []
  const filtered = Boolean(filters.status || filters.search)

  return (
    <section className="space-y-6">
      <SellerPageHeader
        storeFilter
        title={t("returns.title")}
        description={t("returns.description")}
      />

      <StatusTabs
        label={t("returns.tabsLabel")}
        allLabel={t("returns.all")}
        values={returnStatuses}
        current={filters.status}
        renderLabel={(status) => t(`returnStatus.${status}`)}
        count={query.data?.total}
        onSelect={(status) => applyFilters({ status })}
      />

      <form
        role="search"
        aria-label={t("returns.searchLabel")}
        className="relative"
        onSubmit={(event) => {
          event.preventDefault()
          const value = new FormData(event.currentTarget).get("q")
          const search = typeof value === "string" ? value.trim() : ""
          applyFilters({ search: search || undefined })
        }}
      >
        <Search
          size={16}
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#8a847c]"
        />
        <input
          key={filters.search ?? ""}
          name="q"
          type="search"
          maxLength={100}
          defaultValue={filters.search}
          aria-label={t("returns.searchLabel")}
          placeholder={t("returns.searchPlaceholder")}
          className={cn(sellerField.input, "pl-9")}
        />
      </form>

      {query.isPending ? (
        <LoadingCard />
      ) : query.isError ? (
        <SellerQueryError
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : items.length === 0 ? (
        <SellerNotice
          action={
            filtered ? (
              <button
                type="button"
                className={sellerButton.small}
                onClick={() => {
                  setHistory([])
                  navigate({})
                }}
              >
                {t("returns.clearFilters")}
              </button>
            ) : undefined
          }
        >
          {filtered ? t("returns.emptyFiltered") : t("returns.empty")}
        </SellerNotice>
      ) : (
        <div
          className={cn(
            "overflow-x-auto rounded-lg bg-[#f3efe9]",
            query.isFetching && "opacity-70"
          )}
          aria-busy={query.isFetching}
        >
          <table className="w-full min-w-[960px] border-collapse text-sm">
            <thead className="bg-[#fbf8f3] text-left text-xs font-semibold tracking-wide text-[#6b6863] uppercase">
              <tr>
                <th className="px-4 py-3">{t("returns.columns.code")}</th>
                <th className="px-4 py-3">{t("returns.columns.buyer")}</th>
                <th className="px-4 py-3">{t("returns.columns.reason")}</th>
                <th className="px-4 py-3">{t("returns.columns.amount")}</th>
                <th className="px-4 py-3">{t("returns.columns.deadline")}</th>
                <th className="px-4 py-3">{t("returns.columns.status")}</th>
                <th className="px-4 py-3 text-right">
                  {t("returns.columns.actions")}
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const href = sellerHref(`/returns/${item.orderId}`, storeId)
                const deadline = pendingDeadline(item)
                const overdue = deadline && isPastDeadline(deadline.at, now)
                return (
                  <tr
                    key={item.orderId}
                    className="border-t border-[#ddd5cb] align-top"
                  >
                    <td className="px-4 py-3">
                      <Link
                        href={href}
                        className="font-semibold text-[#247456] hover:underline"
                      >
                        {item.returnCode}
                      </Link>
                      <p className="text-xs text-[#6b6863]">
                        {item.storeOrderCode} ·{" "}
                        {formatDateTime(item.requestedAt, locale)}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-semibold">
                      {item.buyerName}
                    </td>
                    <td className="max-w-64 px-4 py-3">
                      <p className="line-clamp-2">{item.reason}</p>
                    </td>
                    <td className="px-4 py-3 font-semibold whitespace-nowrap">
                      {formatVnd(item.requestedAmount)}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {deadline ? (
                        <>
                          <p>
                            {t(`returns.${deadline.kind}`, {
                              time: formatDateTime(deadline.at, locale),
                            })}
                          </p>
                          {overdue && (
                            <SellerBadge tone="red" className="mt-1">
                              {t("returns.overdue")}
                            </SellerBadge>
                          )}
                        </>
                      ) : (
                        <span className="text-[#8a847c]">
                          {t("common.none")}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <ReturnStatusBadge status={item.status} />
                        {item.dispute && (
                          <SellerBadge
                            tone={
                              item.dispute.status === "ChoXuLy"
                                ? "amber"
                                : "neutral"
                            }
                          >
                            {item.dispute.outcome
                              ? t(`disputeOutcomeShort.${item.dispute.outcome}`)
                              : t(`disputeStatus.${item.dispute.status}`)}
                          </SellerBadge>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end">
                        <Link
                          href={href}
                          aria-label={t("returns.view", {
                            code: item.returnCode,
                          })}
                          title={t("returns.view", { code: item.returnCode })}
                          className="inline-flex size-8 items-center justify-center rounded-md border border-[#d8ccbe] bg-[#fbf8f3] text-[#6b6863] hover:text-[#247456]"
                        >
                          <Eye className="size-4" aria-hidden />
                        </Link>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {(items.length > 0 || filters.cursor) && !query.isError && (
        <CursorPager
          summary={t("returns.showing", {
            count: items.length,
            total: query.data?.total ?? 0,
          })}
          canGoBack={Boolean(filters.cursor)}
          backIsFirst={history.at(-1) === undefined}
          nextCursor={query.data?.nextCursor ?? null}
          disabled={query.isFetching}
          onBack={() => {
            const previous = history.at(-1)
            setHistory((stack) => stack.slice(0, -1))
            navigate({ ...filters, cursor: previous })
          }}
          onNext={(cursor) => {
            setHistory((stack) => [...stack, filters.cursor])
            navigate({ ...filters, cursor })
          }}
        />
      )}
    </section>
  )
}
