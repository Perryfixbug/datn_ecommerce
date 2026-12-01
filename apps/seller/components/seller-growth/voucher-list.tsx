"use client"

import { useStoreVouchersList } from "@shared/api-client/shop"
import { cn } from "@shared/ui/lib/utils"
import { keepPreviousData } from "@tanstack/react-query"
import { Plus, Search } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import { useState } from "react"

import { Link } from "@/i18n/navigation"

import { sellerHref } from "../seller/seller-helpers"
import { SellerQueryError } from "../seller/seller-query-state"
import {
  SellerBadge,
  SellerCard,
  SellerNotice,
  SellerPageHeader,
  sellerButton,
  sellerField,
} from "../seller/seller-ui"
import {
  VOUCHER_STATUSES,
  currentCursor,
  formatVnd,
  popCursor,
  pushCursor,
  voucherStatusTone,
  type StoreVoucher,
  type VoucherStatus,
} from "./growth-helpers"
import { CardLoading, CursorPager, EmptyState, StoreGate } from "./growth-ui"
import { MarketingSummary } from "./marketing-summary"

const PAGE_SIZE = 20

/** Mức giảm: phần trăm kèm trần hoặc số tiền cố định. */
export function useVoucherDiscountLabel() {
  const t = useTranslations("sellerGrowth.vouchers")
  return (
    voucher: Pick<
      StoreVoucher,
      "discountType" | "discountValue" | "maxDiscount"
    >
  ) =>
    voucher.discountType === "PhanTram"
      ? voucher.maxDiscount
        ? t("percentWithMax", {
            value: voucher.discountValue,
            max: formatVnd(voucher.maxDiscount),
          })
        : t("percent", { value: voucher.discountValue })
      : formatVnd(voucher.discountValue)
}

export function SellerVoucherList() {
  const t = useTranslations("sellerGrowth.vouchers")
  return (
    <StoreGate title={t("title")}>
      {(store) => <VoucherListContent storeId={store.storeId} />}
    </StoreGate>
  )
}

function VoucherListContent({ storeId }: { storeId: string }) {
  const t = useTranslations("sellerGrowth.vouchers")
  const format = useFormatter()
  const discountLabel = useVoucherDiscountLabel()
  const [status, setStatus] = useState<VoucherStatus | "all">("all")
  const [searchDraft, setSearchDraft] = useState("")
  const [search, setSearch] = useState("")
  const [stack, setStack] = useState<string[]>([])
  const cursor = currentCursor(stack)
  const query = useStoreVouchersList(
    storeId,
    {
      limit: PAGE_SIZE,
      ...(status !== "all" ? { status } : {}),
      ...(search ? { search } : {}),
      ...(cursor ? { cursor } : {}),
    },
    { query: { placeholderData: keepPreviousData } }
  )
  const items = query.data?.items
  const dateTime = (value: string) =>
    format.dateTime(new Date(value), { dateStyle: "short", timeStyle: "short" })

  return (
    <section className="space-y-6">
      <SellerPageHeader
        storeFilter
        title={t("title")}
        description={t("description")}
        actions={
          <Link
            href={sellerHref("/vouchers/new", storeId)}
            className={sellerButton.primary}
          >
            <Plus size={16} aria-hidden />
            {t("create")}
          </Link>
        }
      />
      <SellerNotice>{t("noEditNotice")}</SellerNotice>

      <SellerCard>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label={t("statusFilter")}
            className="flex flex-wrap gap-2"
          >
            {(["all", ...VOUCHER_STATUSES] as const).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={status === key}
                onClick={() => {
                  setStatus(key)
                  setStack([])
                }}
                className="rounded-full border border-[#d8ccbe] bg-[#fbf8f3] px-4 py-1.5 text-sm text-[#6b6863] aria-pressed:border-[#65be9c] aria-pressed:bg-[#e8f3ee] aria-pressed:font-semibold aria-pressed:text-[#247456]"
              >
                {key === "all" ? t("all") : t(`status.${key}`)}
              </button>
            ))}
          </div>
          <form
            role="search"
            className="relative w-full sm:w-64"
            onSubmit={(event) => {
              event.preventDefault()
              setSearch(searchDraft.trim())
              setStack([])
            }}
          >
            <Search
              size={16}
              aria-hidden
              className="absolute top-1/2 left-3 -translate-y-1/2 text-[#9a948c]"
            />
            <input
              type="search"
              value={searchDraft}
              maxLength={100}
              onChange={(event) => setSearchDraft(event.target.value)}
              placeholder={t("searchPlaceholder")}
              aria-label={t("searchPlaceholder")}
              className={cn(sellerField.input, "h-10 pl-9")}
            />
          </form>
        </div>

        {query.isPending && <CardLoading rows={2} />}
        {query.isError && (
          <SellerQueryError
            error={query.error}
            onRetry={() => query.refetch()}
          />
        )}
        {items && items.length === 0 && (
          <EmptyState>
            {search || status !== "all" ? t("noMatch") : t("empty")}
          </EmptyState>
        )}
        {items && items.length > 0 && (
          <div className="overflow-x-auto rounded-lg bg-[#fbf8f3]">
            <table className="w-full min-w-[860px] text-sm">
              <thead>
                <tr className="border-b border-[#e4dbcf] text-left text-xs font-semibold text-[#6b6863] uppercase">
                  <th className="px-4 py-3">{t("headings.voucher")}</th>
                  <th className="px-4 py-3">{t("headings.discount")}</th>
                  <th className="px-4 py-3">{t("headings.minOrder")}</th>
                  <th className="px-4 py-3">{t("headings.usage")}</th>
                  <th className="px-4 py-3">{t("headings.time")}</th>
                  <th className="px-4 py-3">{t("headings.status")}</th>
                  <th className="px-4 py-3">
                    <span className="sr-only">{t("headings.actions")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((voucher) => (
                  <tr
                    key={voucher.voucherId}
                    className="border-b border-[#efe8de] last:border-0"
                  >
                    <td className="px-4 py-3">
                      <span className="block font-semibold">
                        {voucher.name}
                      </span>
                      <span className="font-mono text-xs text-[#6b6863]">
                        {voucher.code}
                      </span>
                    </td>
                    <td className="px-4 py-3">{discountLabel(voucher)}</td>
                    <td className="px-4 py-3">
                      {formatVnd(voucher.minOrderValue)}
                    </td>
                    <td className="px-4 py-3">
                      {t("usage", {
                        used: voucher.usedCount,
                        limit: voucher.usageLimit,
                      })}
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap text-[#6b6863]">
                      {dateTime(voucher.startsAt)}
                      <br />
                      {dateTime(voucher.endsAt)}
                    </td>
                    <td className="px-4 py-3">
                      <SellerBadge tone={voucherStatusTone(voucher.status)}>
                        {t(`status.${voucher.status}`)}
                      </SellerBadge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={sellerHref(
                          `/vouchers/${voucher.voucherId}`,
                          storeId
                        )}
                        className={sellerButton.small}
                      >
                        {t("view")}
                      </Link>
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

      <MarketingSummary storeId={storeId} />
    </section>
  )
}
