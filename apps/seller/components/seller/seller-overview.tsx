"use client"

import { useSellerAnalyticsGetOverview } from "@shared/api-client/shop"
import { useTranslations } from "next-intl"

import {
  ExportButton,
  FinanceSection,
  GrowthSection,
  OperationsSection,
  RecentOrdersSection,
  TodoSection,
  TopProductsSection,
} from "@/components/seller-growth/analytics-sections"
import { periodParams } from "@/components/seller-growth/growth-helpers"
import {
  PeriodPicker,
  StoreGate,
  usePeriodFromUrl,
  usePeriodLabel,
} from "@/components/seller-growth/growth-ui"

import { SellerPageHeader } from "./seller-ui"

/** Tổng quan kênh người bán (S-045): kỳ mặc định 30 ngày, so sánh kỳ trước. */
export function SellerOverview() {
  const t = useTranslations("sellerGrowth.overview")
  return (
    <StoreGate title={t("greetingFallback")}>
      {(store) => (
        <OverviewContent storeId={store.storeId} storeName={store.name} />
      )}
    </StoreGate>
  )
}

function OverviewContent({
  storeId,
  storeName,
}: {
  storeId: string
  storeName: string
}) {
  const t = useTranslations("sellerGrowth.overview")
  const [selection, setSelection] = usePeriodFromUrl()
  const params = periodParams(selection)
  const periodLabel = usePeriodLabel(selection)
  // Việc cần làm là snapshot hiện tại; lấy theo kỳ mặc định để không gọi lại khi đổi kỳ.
  const overview = useSellerAnalyticsGetOverview(storeId, {
    period: "last30Days",
  })
  const section = { storeId, params, periodLabel }

  return (
    <section className="space-y-6">
      <SellerPageHeader
        title={t("greeting", { name: storeName })}
        actions={
          <ExportButton
            storeId={storeId}
            params={params}
            selection={selection}
          />
        }
      />
      <PeriodPicker value={selection} onChange={setSelection} />
      <TodoSection
        storeId={storeId}
        todo={overview.data?.todo}
        pending={overview.isPending}
        error={overview.error}
        onRetry={() => overview.refetch()}
      />
      <FinanceSection {...section} />
      <OperationsSection {...section} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <GrowthSection {...section} />
        <TopProductsSection {...section} />
      </div>
      <RecentOrdersSection storeId={storeId} />
    </section>
  )
}
