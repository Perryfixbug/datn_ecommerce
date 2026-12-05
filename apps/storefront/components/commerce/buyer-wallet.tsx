"use client"

import {
  buyerWalletListTransactions,
  getBuyerWalletListTransactionsQueryKey,
  useBuyerWalletGetSummary,
} from "@shared/api-client/shop"
import { AnhaSelect } from "@shared/ui/components/anha-select"
import { useInfiniteQuery } from "@tanstack/react-query"
import { orderPath } from "@shared/ui/lib/public-refs"
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  KeyRound,
  Wallet,
} from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"

import { Link } from "@/i18n/navigation"

import {
  failureText,
  formatDateTime,
  formatMoney,
  readFailure,
} from "./commerce-helpers"
import type { WalletTransaction } from "./commerce-types"
import { BackLink, LoadError, outlineButton, pillButton } from "./commerce-ui"
import { type WalletAction, WalletActions } from "./wallet-actions"
import {
  WALLET_TYPE_FILTERS,
  signedMoney,
  walletParams,
  type WalletFilter,
} from "./wallet-helpers"

// Ví Anhà của người mua (C-060): số dư, lịch sử, nạp qua VNPay, rút tiền (giả lập) và mã PIN.

type CommonKey = "apiUnavailable" | "unauthorized" | "forbidden" | "failed"

const amountTone = {
  credit: "text-[#247456]",
  debit: "text-[#b42318]",
  neutral: "text-[#252821]",
} as const
const statusTone = {
  ThanhCong: "bg-[#e3efe8] text-[#247456]",
  DangXuLy: "bg-[#fdf6e7] text-[#8a5a00]",
  ThatBai: "bg-[#fbe9e7] text-[#b42318]",
} as const satisfies Record<WalletTransaction["status"], string>
const input =
  "h-9 rounded-sm border border-[#d8ccbe] bg-[#fbf8f3] px-3 text-sm text-[#252821]"

export function BuyerWallet() {
  const t = useTranslations("commerce")
  const text = (key: CommonKey) => t(`common.${key}`)
  const [action, setAction] = useState<WalletAction>()
  const [filter, setFilter] = useState<WalletFilter>({
    type: "",
    from: "",
    to: "",
  })
  const summary = useBuyerWalletGetSummary({ query: { retry: false } })
  const params = walletParams(filter)
  const list = useInfiniteQuery({
    queryKey: [...getBuyerWalletListTransactionsQueryKey(params), "infinite"],
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) =>
      buyerWalletListTransactions(
        pageParam ? { ...params, cursor: pageParam } : params,
        undefined,
        signal
      ),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    retry: false,
  })
  const items = list.data?.pages.flatMap((page) => page.items) ?? []
  const filtered = Boolean(filter.type || filter.from || filter.to)

  return (
    <section className="anha-shop-width space-y-5 py-8 text-[#252821]">
      <BackLink href="/">{t("common.backHome")}</BackLink>
      <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
        {t("wallet.title")}
      </h1>

      <section
        aria-label={t("wallet.balanceLabel")}
        className="flex flex-wrap items-center gap-4 rounded-md bg-[#f3efe9] p-5"
      >
        <span className="grid size-12 place-items-center rounded-full bg-[#e3efe8] text-[#247456]">
          <Wallet size={22} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-[#6b6863]">{t("wallet.available")}</p>
          {summary.isPending && (
            <p role="status" className="text-sm">
              {t("wallet.loading")}
            </p>
          )}
          {summary.data && (
            <p className="text-3xl font-bold text-[#247456]">
              {formatMoney(summary.data.available)}
            </p>
          )}
          {summary.isError && (
            <LoadError
              message={failureText(readFailure(summary.error), text)}
              retry={() => void summary.refetch()}
            />
          )}
        </div>
        {summary.data && (
          <span
            className={`rounded-sm px-3 py-1 text-xs font-medium ${summary.data.status === "HoatDong" ? "bg-[#e3efe8] text-[#247456]" : "bg-[#fbe9e7] text-[#b42318]"}`}
          >
            {t(`wallet.status.${summary.data.status}`)}
          </span>
        )}
        {summary.data && (
          <div className="flex w-full flex-wrap gap-3">
            <button
              type="button"
              className={pillButton}
              disabled={summary.data.status === "BiKhoa"}
              onClick={() => setAction("topUp")}
            >
              <ArrowDownToLine size={16} aria-hidden className="mr-2" />
              {t("wallet.actions.topUp")}
            </button>
            <button
              type="button"
              className={outlineButton}
              disabled={summary.data.status === "BiKhoa"}
              onClick={() => setAction("withdraw")}
            >
              <ArrowUpFromLine size={16} aria-hidden className="mr-2" />
              {t("wallet.actions.withdraw")}
            </button>
            <button
              type="button"
              className="inline-flex h-11 items-center px-2 text-sm font-semibold text-[#247456] hover:underline"
              onClick={() => setAction("pin")}
            >
              <KeyRound size={16} aria-hidden className="mr-2" />
              {summary.data.pinSet
                ? t("wallet.actions.changePin")
                : t("wallet.actions.setPin")}
            </button>
          </div>
        )}
        {summary.data?.pinLockedUntil && (
          <p role="alert" className="w-full text-xs text-[#b42318]">
            {t("wallet.pinLocked", {
              time: formatDateTime(summary.data.pinLockedUntil),
            })}
          </p>
        )}
        <p className="w-full text-xs text-[#6b6863]">{t("wallet.note")}</p>
      </section>
      {summary.data && (
        <WalletActions
          action={action}
          summary={summary.data}
          onClose={() => setAction(undefined)}
          onOpen={setAction}
        />
      )}

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">{t("wallet.history")}</h2>
        <div className="flex flex-wrap items-end gap-3 text-xs">
          <label className="grid gap-1">
            {t("wallet.type")}
            <AnhaSelect
              className={input}
              value={filter.type}
              onValueChange={(next) =>
                setFilter((current) => ({
                  ...current,
                  type: next as WalletFilter["type"],
                }))
              }
              options={[
                { value: "", label: t("wallet.allTypes") },
                ...WALLET_TYPE_FILTERS.map((type) => ({
                  value: type,
                  label: t(`wallet.types.${type}`),
                })),
              ]}
            />
          </label>
          <label className="grid gap-1">
            {t("wallet.from")}
            <input
              type="date"
              className={input}
              value={filter.from}
              max={filter.to || undefined}
              onChange={(event) =>
                setFilter((current) => ({
                  ...current,
                  from: event.target.value,
                }))
              }
            />
          </label>
          <label className="grid gap-1">
            {t("wallet.to")}
            <input
              type="date"
              className={input}
              value={filter.to}
              min={filter.from || undefined}
              onChange={(event) =>
                setFilter((current) => ({ ...current, to: event.target.value }))
              }
            />
          </label>
          {filtered && (
            <button
              type="button"
              className="h-9 font-semibold text-[#247456] hover:underline"
              onClick={() => setFilter({ type: "", from: "", to: "" })}
            >
              {t("wallet.clear")}
            </button>
          )}
        </div>

        {list.isPending && <p role="status">{t("wallet.loadingHistory")}</p>}
        {list.isError && !items.length && (
          <LoadError
            message={failureText(readFailure(list.error), text)}
            retry={() => void list.refetch()}
          />
        )}
        {list.isSuccess && !items.length && (
          <p className="rounded-md bg-[#f3efe9] p-6 text-sm">
            {filtered ? t("wallet.emptyFiltered") : t("wallet.empty")}
          </p>
        )}
        {items.length > 0 && (
          <ul className="divide-y divide-[#ddd5cb] rounded-md bg-[#f3efe9] px-5">
            {items.map((item) => (
              <TransactionRow key={item.transactionId} item={item} />
            ))}
          </ul>
        )}
        {list.isFetchNextPageError && (
          <LoadError
            message={failureText(readFailure(list.error), text)}
            retry={() => void list.fetchNextPage()}
          />
        )}
        {list.hasNextPage && !list.isFetchNextPageError && (
          <div className="flex justify-center">
            <button
              type="button"
              disabled={list.isFetchingNextPage}
              className={`${outlineButton} rounded-sm`}
              onClick={() => void list.fetchNextPage()}
            >
              {list.isFetchingNextPage
                ? t("common.loadingMore")
                : t("wallet.loadMore")}
            </button>
          </div>
        )}
      </section>
    </section>
  )
}

function TransactionRow({ item }: { item: WalletTransaction }) {
  const t = useTranslations("commerce.wallet")
  const amount = signedMoney(item.amount)
  const code = item.storeOrderCode ?? item.orderCode
  const order = code ? t("order", { code }) : null
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm">
      <div className="min-w-0 flex-1">
        <strong className="block font-semibold">
          {t(`types.${item.type}`)}
          {item.storeName && (
            <span className="font-normal text-[#6b6863]">
              {" "}
              · {item.storeName}
            </span>
          )}
        </strong>
        <span className="text-xs text-[#6b6863]">
          {[
            formatDateTime(item.createdAt),
            item.code && t("code", { code: item.code }),
            item.payout &&
              t("payoutTo", {
                bank: item.payout.bankName,
                last4: item.payout.accountLast4,
              }),
            item.note,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        {order &&
          (item.storeOrderCode ? (
            <Link
              href={orderPath(item.storeOrderCode)}
              className="block text-xs font-semibold text-[#247456] hover:underline"
            >
              {order}
            </Link>
          ) : (
            <span className="block text-xs text-[#6b6863]">{order}</span>
          ))}
      </div>
      <span
        className={`rounded-sm px-2 py-1 text-[11px] font-medium ${statusTone[item.status]}`}
      >
        {t(`txStatus.${item.status}`)}
      </span>
      <strong
        className={`w-32 text-right font-semibold ${amountTone[amount.tone]}`}
      >
        {amount.text}
      </strong>
    </li>
  )
}
