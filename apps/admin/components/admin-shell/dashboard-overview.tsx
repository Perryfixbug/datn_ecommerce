"use client"

import {
  useAnalyticsGetFinance,
  useAnalyticsGetGrowth,
  useAnalyticsGetOperations,
  useAnalyticsGetOverview,
  useAnalyticsGetRanking,
  useCasesListAdminCases,
  useStoresListAdminStores,
} from "@shared/api-client/admin"
import { useLocale, useTranslations } from "next-intl"
import { useState, type ReactNode } from "react"

import { Link } from "@/i18n/navigation"

import { ApiErrorNotice } from "./api-state"
import {
  buildCustomRange,
  buildPresetRange,
  growthDelta,
  inclusiveEnd,
  ratio,
  type AnalyticsRange,
  type CustomRangeError,
  type DashboardPreset,
} from "./dashboard-range"

type QueryState = {
  isPending: boolean
  isError: boolean
  error: unknown
  refetch: () => unknown
}

const PRESETS: DashboardPreset[] = [
  "today",
  "last7Days",
  "last30Days",
  "custom",
]

function useFormats() {
  const locale = useLocale()
  const tag = locale === "vi" ? "vi-VN" : locale
  const money = new Intl.NumberFormat(tag, {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  })
  const number = new Intl.NumberFormat(tag)
  const percent = new Intl.NumberFormat(tag, {
    style: "percent",
    maximumFractionDigits: 1,
  })
  const date = new Intl.DateTimeFormat(tag, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  })
  return {
    // Số tiền VND trả về dạng chuỗi số nguyên nên đổi qua BigInt để không mất
    // độ chính xác.
    money: (value: string | undefined) =>
      value === undefined ? "—" : money.format(BigInt(value)),
    number: (value: number | null | undefined) =>
      value == null ? "—" : number.format(value),
    percent: (value: number | null | undefined) =>
      value == null ? "—" : percent.format(value),
    date: (value: Date) => date.format(value),
  }
}

function Card({
  title,
  subtitle,
  children,
  className = "",
}: {
  title: string
  subtitle?: string
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`rounded-lg bg-[#f3efe9] p-5 ${className}`}>
      <h2 className="text-base font-semibold">{title}</h2>
      {subtitle && <p className="mt-0.5 text-xs text-[#6b6863]">{subtitle}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

/** Nội dung panel kèm trạng thái tải/lỗi của query tương ứng. */
function QueryBody({
  query,
  children,
}: {
  query: QueryState
  children: ReactNode
}) {
  const t = useTranslations("adminShell.states")
  if (query.isPending)
    return (
      <p role="status" className="text-sm text-[#6b6863]">
        {t("loading")}
      </p>
    )
  if (query.isError)
    return (
      <ApiErrorNotice error={query.error} onRetry={() => query.refetch()} />
    )
  return <>{children}</>
}

function TaskTile({
  href,
  count,
  label,
  query,
}: {
  href: string
  count: number | undefined
  label: string
  query: QueryState
}) {
  const t = useTranslations("adminShell.states")
  return (
    <Link
      href={href}
      className="grid gap-1 rounded-md bg-[#f9f6f2]/70 px-4 py-3 transition-colors hover:bg-[#f9f6f2]"
    >
      <strong className="text-2xl font-bold text-[#247456]">
        {query.isPending ? "…" : query.isError ? "—" : (count ?? "—")}
      </strong>
      <span className="text-xs text-[#252821]">{label}</span>
      {query.isError && (
        <span className="text-[11px] text-[#b42318]">{t("short")}</span>
      )}
    </Link>
  )
}

function Metric({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-[#6b6863]">{label}</dt>
      <dd className="mt-1 truncate text-lg font-bold">{value}</dd>
    </div>
  )
}

function Row({
  label,
  value,
  tone,
}: {
  label: string
  value: ReactNode
  tone?: "good" | "warn"
}) {
  const color =
    tone === "good"
      ? "text-[#247456]"
      : tone === "warn"
        ? "text-[#a16207]"
        : "text-[#252821]"
  return (
    <div className="flex items-center justify-between gap-3 border-b border-[#e6ded3] py-2 text-sm last:border-b-0">
      <dt className="text-[#3d3f39]">{label}</dt>
      <dd className={`font-semibold ${color}`}>{value}</dd>
    </div>
  )
}

function PeriodPicker({
  preset,
  onPreset,
  onCustom,
}: {
  preset: DashboardPreset
  onPreset: (preset: DashboardPreset) => void
  onCustom: (range: AnalyticsRange) => void
}) {
  const t = useTranslations("adminShell.dashboard.period")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [error, setError] = useState<CustomRangeError | null>(null)

  function apply() {
    const result = buildCustomRange(from, to, new Date())
    if ("error" in result) {
      setError(result.error)
      return
    }
    setError(null)
    onCustom(result.range)
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div
        role="group"
        aria-label={t("label")}
        className="inline-flex rounded-full border border-[#ddd5cb] bg-white p-1"
      >
        {PRESETS.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={preset === id}
            onClick={() => onPreset(id)}
            className="h-8 rounded-full px-4 text-xs font-medium text-[#252821] transition-colors hover:bg-[#f3efe9] aria-pressed:border aria-pressed:border-[#247456] aria-pressed:bg-[#e8f3ee] aria-pressed:font-semibold aria-pressed:text-[#247456]"
          >
            {t(id)}
          </button>
        ))}
      </div>
      {preset === "custom" && (
        <div className="flex flex-wrap items-end gap-2 text-xs">
          <label className="grid gap-1">
            {t("from")}
            <input
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
              className="anha-admin-field h-9 py-1"
            />
          </label>
          <label className="grid gap-1">
            {t("to")}
            <input
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
              className="anha-admin-field h-9 py-1"
            />
          </label>
          <button type="button" className="anha-admin-button" onClick={apply}>
            {t("apply")}
          </button>
          {error && (
            <p role="alert" className="w-full text-[#b42318]">
              {t(`errors.${error}`)}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

export function DashboardOverview() {
  const t = useTranslations("adminShell.dashboard")
  const f = useFormats()
  const [preset, setPreset] = useState<DashboardPreset>("last30Days")
  // Khoảng được chốt khi người dùng chọn để query key ổn định giữa các lần render.
  const [range, setRange] = useState<AnalyticsRange>(() =>
    buildPresetRange("last30Days", new Date())
  )

  const overview = useAnalyticsGetOverview(range)
  const finance = useAnalyticsGetFinance(range)
  const operations = useAnalyticsGetOperations(range)
  const ranking = useAnalyticsGetRanking(range)
  const growth = useAnalyticsGetGrowth(range)
  const pendingStores = useStoresListAdminStores({
    limit: 1,
    verificationStatus: "ChoDuyet",
  })
  const activeStores = useStoresListAdminStores({
    limit: 1,
    status: "HoatDong",
  })
  const pendingDisputes = useCasesListAdminCases({
    limit: 1,
    kind: "dispute",
    status: "ChoXuLy",
  })
  const pendingReports = useCasesListAdminCases({
    limit: 1,
    kind: "report",
    status: "ChoXuLy",
  })

  function choosePreset(next: DashboardPreset) {
    setPreset(next)
    if (next !== "custom") setRange(buildPresetRange(next, new Date()))
  }

  const period = overview.data
  const rangeLabel = period
    ? period.from
      ? t("rangeBetween", {
          from: f.date(new Date(period.from)),
          to: f.date(inclusiveEnd(period.to)),
        })
      : t("rangeUntil", { to: f.date(inclusiveEnd(period.to)) })
    : null
  const points = growth.data?.points ?? []
  const lastPoint = points[points.length - 1]
  const firstPoint = points[0]
  const newAccounts = growthDelta(points, "totalUsers")
  const newStores = growthDelta(points, "totalStores")
  const totalOrders = overview.data?.totalOrders ?? 0

  return (
    <div className="mx-auto max-w-[976px] space-y-5">
      <div>
        <h1 className="text-[28px] leading-tight font-bold tracking-tight md:text-[36px]">
          {t("title")}
        </h1>
        <p className="mt-2 text-sm text-[#6b6863]">
          {t("subtitle")}
          {rangeLabel && ` · ${rangeLabel}`}
        </p>
      </div>

      <PeriodPicker
        preset={preset}
        onPreset={choosePreset}
        onCustom={setRange}
      />

      <Card title={t("tasks.title")} subtitle={t("tasks.subtitle")}>
        <div className="grid gap-3 sm:grid-cols-3">
          <TaskTile
            href="/stores"
            count={pendingStores.data?.total}
            label={t("tasks.pendingStores")}
            query={pendingStores}
          />
          <TaskTile
            href="/cases"
            count={pendingDisputes.data?.total}
            label={t("tasks.pendingDisputes")}
            query={pendingDisputes}
          />
          <TaskTile
            href="/cases"
            count={pendingReports.data?.total}
            label={t("tasks.pendingReports")}
            query={pendingReports}
          />
        </div>
      </Card>

      <Card title={t("finance.title")} subtitle={t("finance.subtitle")}>
        <QueryBody query={finance}>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Metric
              label={t("finance.totalPayments")}
              value={f.money(finance.data?.totalPayments)}
            />
            <Metric
              label={t("finance.totalRefunds")}
              value={f.money(finance.data?.totalRefunds)}
            />
            <Metric
              label={t("finance.successfulOrders")}
              value={f.number(overview.data?.byStatus.ThanhCong)}
            />
            <Metric
              label={t("finance.newAccounts")}
              value={f.number(newAccounts)}
            />
          </dl>
        </QueryBody>
      </Card>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card title={t("growth.title")} subtitle={t("growth.subtitle")}>
          <QueryBody query={growth}>
            <dl>
              <Row
                label={t("growth.totalUsers")}
                value={t("growth.change", {
                  from: f.number(firstPoint?.totalUsers),
                  to: f.number(lastPoint?.totalUsers),
                  delta: f.number(newAccounts),
                })}
              />
              <Row
                label={t("growth.totalStores")}
                value={t("growth.change", {
                  from: f.number(firstPoint?.totalStores),
                  to: f.number(lastPoint?.totalStores),
                  delta: f.number(newStores),
                })}
              />
              <Row
                label={t("growth.inactiveUsers")}
                value={f.number(lastPoint?.inactiveUsers)}
                tone="warn"
              />
            </dl>
          </QueryBody>
        </Card>

        <Card title={t("operations.title")} subtitle={t("operations.subtitle")}>
          <QueryBody query={operations}>
            <dl>
              <Row
                label={t("operations.totalOrders")}
                value={f.number(operations.data?.totalOrders)}
              />
              <Row
                label={t("operations.successRate")}
                value={f.percent(
                  overview.data
                    ? ratio(overview.data.byStatus.ThanhCong, totalOrders)
                    : null
                )}
                tone="good"
              />
              <Row
                label={t("operations.cancelRate")}
                value={f.percent(operations.data?.cancelRate)}
              />
              <Row
                label={t("operations.pendingOrders")}
                value={f.number(overview.data?.byStatus.Cho)}
              />
              <Row
                label={t("operations.failedOrders")}
                value={f.number(overview.data?.byStatus.ThatBai)}
                tone="warn"
              />
              <Row
                label={t("operations.activeStores")}
                value={f.number(activeStores.data?.total)}
              />
            </dl>
          </QueryBody>
        </Card>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <Card title={t("ranking.stores")} subtitle={t("ranking.storesHint")}>
          <QueryBody query={ranking}>
            <RankList
              empty={t("ranking.empty")}
              items={(ranking.data?.stores ?? []).slice(0, 5).map((store) => ({
                id: store.storeId,
                name: store.name,
                value: f.money(store.netRevenue),
              }))}
            />
          </QueryBody>
        </Card>
        <Card
          title={t("ranking.products")}
          subtitle={t("ranking.productsHint")}
        >
          <QueryBody query={ranking}>
            <RankList
              empty={t("ranking.empty")}
              items={(ranking.data?.products ?? [])
                .slice(0, 5)
                .map((product) => ({
                  id: product.productId,
                  name: product.name,
                  value: t("ranking.unitsSold", {
                    count: product.unitsSold,
                  }),
                }))}
            />
          </QueryBody>
        </Card>
      </div>
    </div>
  )
}

function RankList({
  items,
  empty,
}: {
  items: { id: string; name: string; value: string }[]
  empty: string
}) {
  if (!items.length) return <p className="text-sm text-[#6b6863]">{empty}</p>
  return (
    <ol className="space-y-1">
      {items.map((item, index) => (
        <li
          key={item.id}
          className={`flex items-center gap-3 rounded-md px-3 py-2.5 text-sm ${index === 0 ? "bg-white" : ""}`}
        >
          <span
            className={`w-4 font-semibold ${index === 0 ? "text-[#247456]" : "text-[#6b6863]"}`}
          >
            {index + 1}
          </span>
          <span className="min-w-0 flex-1 truncate font-medium">
            {item.name}
          </span>
          <strong className="shrink-0">{item.value}</strong>
        </li>
      ))}
    </ol>
  )
}
