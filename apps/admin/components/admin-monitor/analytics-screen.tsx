"use client"

import {
  type AnalyticsGetGrowthQueryResult,
  type AnalyticsGetOperationsQueryResult,
  type AnalyticsGetOverviewQueryResult,
  type AnalyticsGetRankingQueryResult,
  useAnalyticsGetFinance,
  useAnalyticsGetGrowth,
  useAnalyticsGetOperations,
  useAnalyticsGetOverview,
  useAnalyticsGetRanking,
} from "@shared/api-client/admin"
import type { UseQueryResult } from "@tanstack/react-query"
import { useFormatter, useLocale, useTranslations } from "next-intl"
import { useState, type ReactNode } from "react"

import { Link } from "@/i18n/navigation"

import {
  FilterChip,
  MonitorCard,
  PageHeading,
  QueryState,
  fieldClass,
  outlineButton,
  tableHeadClass,
} from "./monitor-ui"
import {
  PERIOD_PRESETS,
  barPercent,
  buildPeriodParams,
  formatPercent,
  formatVnd,
  growthDelta,
  ratio,
  type PeriodParams,
  type PeriodPreset,
} from "./monitor-utils"

// Màu cột theo Figma: xanh cho cuối kỳ (kỳ này), be trầm cho đầu kỳ (mốc so sánh).
const BAR_CURRENT = "#3f9a78"
const BAR_BASELINE = "#b9ab98"

function KpiTile({
  label,
  value,
  note,
}: {
  label: string
  value: ReactNode
  note?: ReactNode
}) {
  return (
    <div className="rounded-lg border border-[#ece5dc] bg-[#fbf8f3] px-4 py-3">
      <dt className="text-xs text-[#6b6863]">{label}</dt>
      <dd className="mt-1 text-xl font-bold text-[#252821] tabular-nums">
        {value}
      </dd>
      {note && <dd className="mt-0.5 text-xs text-[#6b6863]">{note}</dd>}
    </div>
  )
}

export function AnalyticsScreen() {
  const t = useTranslations("adminMonitor.analytics")
  const locale = useLocale()
  const format = useFormatter()
  const [preset, setPreset] = useState<PeriodPreset>("all")
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [rangeError, setRangeError] = useState<string>()
  // Tham số chỉ tính lại khi người dùng đổi kỳ để query key ổn định.
  const [params, setParams] = useState<PeriodParams | undefined>()

  const choosePreset = (next: PeriodPreset) => {
    setPreset(next)
    setRangeError(undefined)
    if (next === "custom") return
    setParams(buildPeriodParams({ preset: next }, new Date()) ?? undefined)
  }

  const applyCustom = () => {
    const built = buildPeriodParams(
      { preset: "custom", fromDate, toDate },
      new Date()
    )
    if (!built) {
      setRangeError(t("invalidRange"))
      return
    }
    setRangeError(undefined)
    setParams(built)
  }

  const overview = useAnalyticsGetOverview(params)
  const finance = useAnalyticsGetFinance(params)
  const operations = useAnalyticsGetOperations(params)
  const growth = useAnalyticsGetGrowth(params)
  const ranking = useAnalyticsGetRanking(params)

  const rangeLabel = (from: string | null | undefined, to: string) =>
    from
      ? t("range", {
          from: format.dateTime(new Date(from), { dateStyle: "short" }),
          to: format.dateTime(new Date(to), { dateStyle: "short" }),
        })
      : t("rangeAll", {
          to: format.dateTime(new Date(to), { dateStyle: "short" }),
        })

  return (
    <div className="space-y-6">
      <PageHeading title={t("title")} description={t("description")} />

      <div className="flex flex-wrap items-start gap-3">
        <div
          role="group"
          aria-label={t("periodLabel")}
          className="flex flex-wrap gap-1 rounded-full border border-[#d8ccbe] bg-white p-1"
        >
          {PERIOD_PRESETS.map((item) => (
            <FilterChip
              key={item}
              active={preset === item}
              onClick={() => choosePreset(item)}
            >
              {t(`presets.${item}`)}
            </FilterChip>
          ))}
        </div>
        {preset === "custom" && (
          <form
            method="post"
            noValidate
            className="flex flex-wrap items-start gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              applyCustom()
            }}
          >
            <label className="grid gap-1 text-xs text-[#6b6863]">
              {t("from")}
              <input
                type="date"
                className={`${fieldClass} w-40`}
                value={fromDate}
                aria-invalid={Boolean(rangeError)}
                onChange={(event) => setFromDate(event.target.value)}
              />
            </label>
            <label className="grid gap-1 text-xs text-[#6b6863]">
              {t("to")}
              <input
                type="date"
                className={`${fieldClass} w-40`}
                value={toDate}
                aria-invalid={Boolean(rangeError)}
                onChange={(event) => setToDate(event.target.value)}
              />
            </label>
            <button type="submit" className={`${outlineButton} mt-5`}>
              {t("apply")}
            </button>
            {rangeError && (
              <p role="alert" className="basis-full text-xs text-[#b42318]">
                {rangeError}
              </p>
            )}
          </form>
        )}
      </div>

      <MonitorCard
        title={t("finance.title")}
        description={
          finance.data && rangeLabel(finance.data.from, finance.data.to)
        }
      >
        <QueryState
          isPending={finance.isPending}
          error={finance.error}
          onRetry={() => void finance.refetch()}
        >
          {finance.data && (
            <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <KpiTile
                label={t("finance.payments")}
                value={formatVnd(finance.data.totalPayments, locale)}
              />
              <KpiTile
                label={t("finance.refunds")}
                value={formatVnd(finance.data.totalRefunds, locale)}
              />
              <KpiTile
                label={t("finance.buyerWallets")}
                value={formatVnd(finance.data.walletBalances.buyers, locale)}
                note={t("finance.asOf", {
                  date: format.dateTime(
                    new Date(finance.data.walletBalances.asOf),
                    { dateStyle: "short", timeStyle: "short" }
                  ),
                })}
              />
              <KpiTile
                label={t("finance.sellerWallets")}
                value={formatVnd(finance.data.walletBalances.sellers, locale)}
                note={t("finance.asOf", {
                  date: format.dateTime(
                    new Date(finance.data.walletBalances.asOf),
                    { dateStyle: "short", timeStyle: "short" }
                  ),
                })}
              />
            </dl>
          )}
        </QueryState>
      </MonitorCard>

      <OperationsSection
        overview={overview}
        operations={operations}
        rangeLabel={rangeLabel}
      />

      <GrowthSection growth={growth} rangeLabel={rangeLabel} />

      <RankingSection ranking={ranking} rangeLabel={rangeLabel} />
    </div>
  )
}

type Loaded<T> = UseQueryResult<T, unknown>

type RangeLabel = (from: string | null | undefined, to: string) => string

function OperationsSection({
  overview,
  operations,
  rangeLabel,
}: {
  overview: Loaded<AnalyticsGetOverviewQueryResult>
  operations: Loaded<AnalyticsGetOperationsQueryResult>
  rangeLabel: RangeLabel
}) {
  const t = useTranslations("adminMonitor.analytics.operations")
  const locale = useLocale()
  const format = useFormatter()
  const data = overview.data
  const ops = operations.data
  const statuses = data
    ? (["ThanhCong", "Cho", "ThatBai", "Huy"] as const).map((key) => ({
        key,
        value: data.byStatus[key],
      }))
    : []
  const maxStatus = Math.max(0, ...statuses.map((item) => item.value))

  return (
    <MonitorCard
      title={t("title")}
      description={ops && rangeLabel(ops.from, ops.to)}
    >
      <QueryState
        isPending={overview.isPending || operations.isPending}
        error={overview.error ?? operations.error}
        onRetry={() => {
          void overview.refetch()
          void operations.refetch()
        }}
      >
        {data && ops && (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <KpiTile
                label={t("totalOrders")}
                value={format.number(ops.totalOrders)}
              />
              <KpiTile
                label={t("successRate")}
                value={formatPercent(
                  ratio(data.byStatus.ThanhCong, data.totalOrders),
                  locale
                )}
                note={t("orders", { count: data.byStatus.ThanhCong })}
              />
              <KpiTile
                label={t("cancelRate")}
                value={formatPercent(ops.cancelRate, locale)}
                note={t("orders", { count: ops.cancelledOrders })}
              />
            </dl>
            <figure className="rounded-lg border border-[#ece5dc] bg-[#fbf8f3] p-4">
              <figcaption className="mb-3 text-xs font-semibold text-[#6b6863]">
                {t("byStatus")}
              </figcaption>
              <ul className="grid gap-2.5">
                {statuses.map((item) => (
                  <li
                    key={item.key}
                    className="grid grid-cols-[96px_minmax(0,1fr)_48px] items-center gap-2 text-xs"
                    title={`${t(`status.${item.key}`)}: ${format.number(item.value)}`}
                  >
                    <span className="text-[#252821]">
                      {t(`status.${item.key}`)}
                    </span>
                    <span className="h-3 rounded-full bg-[#ece5dc]">
                      <span
                        className="block h-full rounded-full"
                        style={{
                          width: `${barPercent(item.value, maxStatus)}%`,
                          background: BAR_CURRENT,
                        }}
                      />
                    </span>
                    <span className="text-right font-semibold text-[#252821] tabular-nums">
                      {format.number(item.value)}
                    </span>
                  </li>
                ))}
              </ul>
            </figure>
          </div>
        )}
      </QueryState>
    </MonitorCard>
  )
}

function GrowthSection({
  growth,
  rangeLabel,
}: {
  growth: Loaded<AnalyticsGetGrowthQueryResult>
  rangeLabel: RangeLabel
}) {
  const t = useTranslations("adminMonitor.analytics.growth")
  const format = useFormatter()
  const data = growth.data
  const first = data?.points[0]
  const last = data?.points.at(-1)
  const delta = data ? growthDelta(data.points) : undefined
  const groups =
    first && last
      ? [
          {
            key: "users",
            start: first.totalUsers,
            end: last.totalUsers,
          },
          {
            key: "stores",
            start: first.totalStores,
            end: last.totalStores,
          },
        ]
      : []

  return (
    <MonitorCard
      title={t("title")}
      description={data && rangeLabel(data.from, data.to)}
      actions={
        groups.length > 0 && (
          <div className="flex gap-4 text-xs text-[#252821]">
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden
                className="size-2.5 rounded-sm"
                style={{ background: BAR_BASELINE }}
              />
              {t("start")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden
                className="size-2.5 rounded-sm"
                style={{ background: BAR_CURRENT }}
              />
              {t("end")}
            </span>
          </div>
        )
      }
    >
      <QueryState
        isPending={growth.isPending}
        error={growth.error}
        isEmpty={!groups.length}
        onRetry={() => void growth.refetch()}
      >
        <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          {/* Mỗi nhóm có thang riêng vì người dùng và cửa hàng khác bậc độ lớn. */}
          <div className="grid grid-cols-2 gap-4 rounded-lg border border-[#ece5dc] bg-[#fbf8f3] p-4">
            {groups.map((group) => {
              const max = Math.max(group.start, group.end)
              return (
                <figure key={group.key} className="grid gap-2">
                  <div className="flex h-44 items-end justify-center gap-1.5 border-b border-[#ddd5cb]">
                    {(
                      [
                        ["start", group.start, BAR_BASELINE],
                        ["end", group.end, BAR_CURRENT],
                      ] as const
                    ).map(([key, value, color]) => (
                      <div
                        key={key}
                        className="flex h-full w-12 flex-col items-center justify-end gap-1"
                        title={`${t(key)}: ${format.number(value)}`}
                      >
                        <span className="text-xs font-semibold text-[#252821] tabular-nums">
                          {format.number(value)}
                        </span>
                        <span
                          className="w-full rounded-t"
                          style={{
                            height: `${barPercent(value, max)}%`,
                            background: color,
                          }}
                        />
                      </div>
                    ))}
                  </div>
                  <figcaption className="text-center text-xs text-[#6b6863]">
                    {t(`series.${group.key}`)}
                  </figcaption>
                </figure>
              )
            })}
          </div>
          <dl className="grid content-start gap-3">
            <KpiTile
              label={t("newUsers")}
              value={delta ? format.number(delta.users) : "—"}
            />
            <KpiTile
              label={t("newStores")}
              value={delta ? format.number(delta.stores) : "—"}
            />
            <KpiTile
              label={t("inactiveUsers")}
              value={
                last?.inactiveUsers == null
                  ? "—"
                  : format.number(last.inactiveUsers)
              }
              note={t("inactiveHint")}
            />
          </dl>
        </div>
      </QueryState>
    </MonitorCard>
  )
}

function RankingSection({
  ranking,
  rangeLabel,
}: {
  ranking: Loaded<AnalyticsGetRankingQueryResult>
  rangeLabel: RangeLabel
}) {
  const t = useTranslations("adminMonitor.analytics.ranking")
  const locale = useLocale()
  const format = useFormatter()
  const [view, setView] = useState<"stores" | "products">("stores")
  const data = ranking.data
  const rows = data ? data[view] : []

  return (
    <MonitorCard
      title={t("title")}
      description={data && rangeLabel(data.from, data.to)}
      actions={
        <div role="group" aria-label={t("viewLabel")} className="flex gap-2">
          <FilterChip
            active={view === "stores"}
            onClick={() => setView("stores")}
          >
            {t("stores")}
          </FilterChip>
          <FilterChip
            active={view === "products"}
            onClick={() => setView("products")}
          >
            {t("products")}
          </FilterChip>
        </div>
      }
    >
      <QueryState
        isPending={ranking.isPending}
        error={ranking.error}
        isEmpty={!rows.length}
        onRetry={() => void ranking.refetch()}
      >
        <div className="overflow-x-auto rounded-lg border border-[#ece5dc] bg-white">
          <table className="w-full min-w-[480px] text-left text-sm">
            <thead className={tableHeadClass}>
              <tr>
                <th scope="col" className="w-12 px-4 py-3">
                  #
                </th>
                <th scope="col" className="px-4 py-3">
                  {view === "stores" ? t("store") : t("product")}
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  {view === "stores" ? t("netRevenue") : t("unitsSold")}
                </th>
              </tr>
            </thead>
            <tbody>
              {data &&
                (view === "stores"
                  ? data.stores.map((store, index) => (
                      <tr
                        key={store.storeId}
                        className="border-t border-[#ece5dc]"
                      >
                        <td className="px-4 py-3 font-semibold">{index + 1}</td>
                        <td className="px-4 py-3">
                          <Link
                            href={`/stores/${store.storeId}`}
                            className="font-medium text-[#252821] hover:text-[#247456] hover:underline"
                          >
                            {store.name}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums">
                          {formatVnd(store.netRevenue, locale)}
                        </td>
                      </tr>
                    ))
                  : data.products.map((product, index) => (
                      <tr
                        key={product.productId}
                        className="border-t border-[#ece5dc]"
                      >
                        <td className="px-4 py-3 font-semibold">{index + 1}</td>
                        <td className="px-4 py-3 font-medium">
                          {product.name}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums">
                          {format.number(product.unitsSold)}
                        </td>
                      </tr>
                    )))}
            </tbody>
          </table>
        </div>
      </QueryState>
    </MonitorCard>
  )
}
