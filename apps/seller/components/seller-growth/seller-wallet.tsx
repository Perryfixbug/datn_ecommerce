"use client"

import {
  useSellerWalletGetSummary,
  useSellerWalletListTransactions,
} from "@shared/api-client/shop"
import { cn } from "@shared/ui/lib/utils"
import { keepPreviousData } from "@tanstack/react-query"
import { ArrowUpFromLine, KeyRound, Wallet } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import { useState } from "react"

import { SellerQueryError } from "../seller/seller-query-state"
import {
  SellerBadge,
  SellerCard,
  SellerNotice,
  SellerPageHeader,
  SellerSkeleton,
  sellerButton,
  sellerField,
} from "../seller/seller-ui"
import {
  currentCursor,
  formatVnd,
  popCursor,
  pushCursor,
  transactionStatusTone,
  vietnamToday,
} from "./growth-helpers"
import {
  type SellerWalletAction,
  SellerWalletActions,
} from "./seller-wallet-actions"
import {
  CardLoading,
  CursorPager,
  EmptyState,
  useSellerStore,
} from "./growth-ui"

const PAGE_SIZE = 20

interface WalletFilters {
  scope: "all" | "store"
  from: string
  to: string
}

/** Ví Anhà của người bán (S-064): số dư, đối soát, mã PIN và rút tiền (giả lập). */
export function SellerWallet() {
  const t = useTranslations("sellerGrowth.wallet")
  const format = useFormatter()
  const summary = useSellerWalletGetSummary()
  const data = summary.data
  const [action, setAction] = useState<SellerWalletAction>()

  return (
    <section className="space-y-6">
      <SellerPageHeader
        storeFilter
        title={t("title")}
        description={t("description")}
        actions={
          data && (
            <SellerBadge tone={data.status === "HoatDong" ? "green" : "red"}>
              {t(`status.${data.status}`)}
            </SellerBadge>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-6 rounded-lg bg-[#f3efe9] p-6">
        <span className="grid size-20 shrink-0 place-items-center rounded-2xl bg-[#e8f3ee] text-[#247456]">
          <Wallet size={40} aria-hidden />
        </span>
        <div className="min-w-0 flex-1 space-y-3">
          {summary.isPending && <SellerSkeleton className="h-16" />}
          {summary.isError && (
            <SellerQueryError
              error={summary.error}
              onRetry={() => summary.refetch()}
            />
          )}
          {data && (
            <dl className="grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-sm text-[#6b6863]">{t("available")}</dt>
                <dd className="text-3xl font-bold text-[#247456]">
                  {formatVnd(data.available)}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-[#6b6863]">{t("held")}</dt>
                <dd className="text-xl font-bold text-[#247456]">
                  {formatVnd(data.held)}
                </dd>
                <dd className="text-xs text-[#6b6863]">{t("heldHint")}</dd>
              </div>
            </dl>
          )}
          {data?.status === "BiKhoa" && (
            <SellerNotice tone="red">{t("lockedNotice")}</SellerNotice>
          )}
          {data && (
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                className={sellerButton.primary}
                disabled={data.status === "BiKhoa"}
                onClick={() => setAction("withdraw")}
              >
                <ArrowUpFromLine size={16} aria-hidden />
                {t("actions.withdraw")}
              </button>
              <button
                type="button"
                className={sellerButton.outline}
                onClick={() => setAction("pin")}
              >
                <KeyRound size={16} aria-hidden />
                {data.pinSet ? t("actions.changePin") : t("actions.setPin")}
              </button>
            </div>
          )}
          {data?.pinLockedUntil && (
            <SellerNotice tone="red">
              {t("pinLocked", {
                time: format.dateTime(new Date(data.pinLockedUntil), {
                  dateStyle: "short",
                  timeStyle: "short",
                }),
              })}
            </SellerNotice>
          )}
          <p className="text-xs text-[#6b6863]">{t("viewOnly")}</p>
        </div>
      </div>
      {data && (
        <SellerWalletActions
          action={action}
          summary={data}
          onClose={() => setAction(undefined)}
          onOpen={setAction}
        />
      )}

      <TransactionHistory />
    </section>
  )
}

function TransactionHistory() {
  const t = useTranslations("sellerGrowth.wallet")
  const format = useFormatter()
  const { store } = useSellerStore()
  const today = vietnamToday()
  const [filters, setFilters] = useState<WalletFilters>({
    scope: "all",
    from: "",
    to: "",
  })
  const [stack, setStack] = useState<string[]>([])
  const cursor = currentCursor(stack)
  const storeScoped = filters.scope === "store" && store
  const invalidRange = Boolean(
    filters.from && filters.to && filters.from > filters.to
  )

  const query = useSellerWalletListTransactions(
    {
      limit: PAGE_SIZE,
      ...(cursor ? { cursor } : {}),
      ...(storeScoped ? { storeId: store.storeId } : {}),
      ...(filters.from ? { from: filters.from } : {}),
      ...(filters.to ? { to: filters.to } : {}),
    },
    { query: { placeholderData: keepPreviousData, enabled: !invalidRange } }
  )
  const update = (patch: Partial<WalletFilters>) => {
    setFilters((prev) => ({ ...prev, ...patch }))
    setStack([])
  }
  const items = query.data?.items

  return (
    <SellerCard
      title={t("history")}
      description={
        query.data ? t("historyTotal", { count: query.data.total }) : undefined
      }
    >
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div
          role="group"
          aria-label={t("scopeLabel")}
          className="inline-flex gap-1 rounded-full"
        >
          {(["all", "store"] as const).map((scope) => (
            <button
              key={scope}
              type="button"
              aria-pressed={filters.scope === scope}
              disabled={scope === "store" && !store}
              onClick={() => update({ scope })}
              className={cn(
                "rounded-full border border-[#d8ccbe] bg-[#fbf8f3] px-4 py-1.5 text-sm text-[#6b6863] disabled:opacity-50",
                "aria-pressed:border-[#65be9c] aria-pressed:bg-[#e8f3ee] aria-pressed:font-semibold aria-pressed:text-[#247456]"
              )}
            >
              {scope === "store" && store
                ? t("scopeStore", { name: store.name })
                : t("scopeAll")}
            </button>
          ))}
        </div>
        <label className="flex flex-col gap-1 text-xs text-[#6b6863]">
          {t("from")}
          <input
            type="date"
            value={filters.from}
            max={filters.to || today}
            onChange={(event) => update({ from: event.target.value })}
            className={cn(sellerField.input, "h-9 w-auto")}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-[#6b6863]">
          {t("to")}
          <input
            type="date"
            value={filters.to}
            min={filters.from || undefined}
            max={today}
            onChange={(event) => update({ to: event.target.value })}
            className={cn(sellerField.input, "h-9 w-auto")}
          />
        </label>
        {(filters.from || filters.to || filters.scope !== "all") && (
          <button
            type="button"
            className={sellerButton.small}
            onClick={() => update({ scope: "all", from: "", to: "" })}
          >
            {t("clearFilters")}
          </button>
        )}
      </div>

      {invalidRange && (
        <SellerNotice tone="amber">{t("invalidRange")}</SellerNotice>
      )}
      {!invalidRange && query.isPending && <CardLoading rows={2} />}
      {query.isError && (
        <SellerQueryError error={query.error} onRetry={() => query.refetch()} />
      )}
      {items && items.length === 0 && <EmptyState>{t("empty")}</EmptyState>}
      {items && items.length > 0 && (
        <div className="overflow-x-auto rounded-lg bg-[#fbf8f3]">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-[#e4dbcf] text-left text-xs font-semibold text-[#6b6863] uppercase">
                <th className="px-4 py-3">{t("headings.code")}</th>
                <th className="px-4 py-3">{t("headings.type")}</th>
                <th className="px-4 py-3">{t("headings.content")}</th>
                <th className="px-4 py-3 text-right">{t("headings.amount")}</th>
                <th className="px-4 py-3">{t("headings.status")}</th>
                <th className="px-4 py-3">{t("headings.time")}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr
                  key={item.transactionId}
                  className="border-b border-[#efe8de] last:border-0"
                >
                  <td className="px-4 py-3 font-semibold">
                    {item.code ?? item.transactionId}
                  </td>
                  <td className="px-4 py-3">{t(`types.${item.type}`)}</td>
                  <td className="px-4 py-3">
                    {item.payout
                      ? t("payoutTo", {
                          bank: item.payout.bankName,
                          last4: item.payout.accountLast4,
                        })
                      : t("content", {
                          order: item.storeOrderCode ?? item.orderId ?? "",
                        })}
                    <span className="block text-xs text-[#6b6863]">
                      {[item.storeName, item.payout?.reference, item.note]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </td>
                  <td
                    className={cn(
                      "px-4 py-3 text-right font-semibold whitespace-nowrap",
                      item.amount.startsWith("-") ? "" : "text-[#247456]"
                    )}
                  >
                    {item.amount.startsWith("-") ? "" : "+"}
                    {formatVnd(item.amount)}
                  </td>
                  <td className="px-4 py-3">
                    <SellerBadge tone={transactionStatusTone(item.status)}>
                      {t(`statuses.${item.status}`)}
                    </SellerBadge>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-[#6b6863]">
                    {format.dateTime(
                      new Date(item.completedAt ?? item.createdAt),
                      { dateStyle: "short", timeStyle: "short" }
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <CursorPager
        hasPrevious={stack.length > 0}
        nextCursor={query.data?.nextCursor}
        busy={query.isFetching}
        onPrevious={() => setStack(popCursor)}
        onNext={(next) => setStack((prev) => pushCursor(prev, next))}
      />
    </SellerCard>
  )
}
