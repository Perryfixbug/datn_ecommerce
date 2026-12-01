"use client"

import { useSellerMarketingAnalyticsGetMarketing } from "@shared/api-client/shop"
import { keepPreviousData } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useState } from "react"

import { SellerQueryError } from "../seller/seller-query-state"
import { SellerCard } from "../seller/seller-ui"
import {
  DEFAULT_PERIOD,
  formatVnd,
  periodParams,
  type PeriodSelection,
} from "./growth-helpers"
import {
  CardLoading,
  EmptyState,
  KpiTile,
  PercentDelta,
  PeriodPicker,
  usePeriodLabel,
} from "./growth-ui"

/** Hiệu quả marketing (S-062): lượt dùng voucher, tổng giảm giá so kỳ trước, số video. */
export function MarketingSummary({ storeId }: { storeId: string }) {
  const t = useTranslations("sellerGrowth.marketing")
  const tp = useTranslations("sellerGrowth.period")
  const [selection, setSelection] = useState<PeriodSelection>({
    key: DEFAULT_PERIOD,
  })
  const params = periodParams(selection)
  const periodLabel = usePeriodLabel(selection)
  const query = useSellerMarketingAnalyticsGetMarketing(storeId, params, {
    query: { placeholderData: keepPreviousData, enabled: Boolean(params) },
  })
  const data = query.data

  return (
    <SellerCard title={t("title")} description={periodLabel}>
      <div className="mb-4">
        <PeriodPicker value={selection} onChange={setSelection} />
      </div>
      {!params && <EmptyState>{tp("customPending")}</EmptyState>}
      {params && query.isPending && <CardLoading />}
      {query.isError && (
        <SellerQueryError error={query.error} onRetry={() => query.refetch()} />
      )}
      {data && (
        <div className="space-y-4">
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <KpiTile
              label={t("usedOrders")}
              value={data.vouchers.usedOrders}
              footer={
                <PercentDelta
                  current={data.vouchers.usedOrders}
                  previous={data.previousVouchers.usedOrders}
                />
              }
            />
            <KpiTile
              label={t("discountTotal")}
              value={formatVnd(data.vouchers.discountTotal)}
              footer={
                <PercentDelta
                  current={data.vouchers.discountTotal}
                  previous={data.previousVouchers.discountTotal}
                />
              }
            />
            <KpiTile
              label={t("revenue")}
              value={formatVnd(data.vouchers.revenue)}
              footer={
                <PercentDelta
                  current={data.vouchers.revenue}
                  previous={data.previousVouchers.revenue}
                />
              }
            />
            <KpiTile
              label={t("videos")}
              value={data.shortVideos.totalVideos}
              footer={
                <span className="text-xs text-[#6b6863]">
                  {t("videosHint")}
                </span>
              }
            />
          </dl>
          {data.vouchers.items.length === 0 ? (
            <EmptyState>{t("noUsage")}</EmptyState>
          ) : (
            <div className="overflow-x-auto rounded-lg bg-[#fbf8f3]">
              <table className="w-full min-w-[560px] text-sm">
                <caption className="px-4 pt-3 text-left text-sm font-semibold">
                  {t("topVouchers")}
                </caption>
                <thead>
                  <tr className="border-b border-[#e4dbcf] text-left text-xs font-semibold text-[#6b6863] uppercase">
                    <th className="px-4 py-3">{t("voucher")}</th>
                    <th className="px-4 py-3 text-right">{t("usedOrders")}</th>
                    <th className="px-4 py-3 text-right">
                      {t("discountTotal")}
                    </th>
                    <th className="px-4 py-3 text-right">{t("revenue")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.vouchers.items.slice(0, 5).map((item) => (
                    <tr
                      key={item.voucherId}
                      className="border-b border-[#efe8de] last:border-0"
                    >
                      <td className="px-4 py-3">
                        <span className="font-semibold">{item.name}</span>
                        {item.code && (
                          <span className="block text-xs text-[#6b6863]">
                            {item.code}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {item.usedOrders}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {formatVnd(item.discountTotal)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {formatVnd(item.revenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </SellerCard>
  )
}
