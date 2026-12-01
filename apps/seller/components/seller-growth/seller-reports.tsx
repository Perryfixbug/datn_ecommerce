"use client"

import { useTranslations } from "next-intl"

import { SellerPageHeader } from "../seller/seller-ui"
import {
  ExportButton,
  FinanceSection,
  GrowthSection,
  OperationsSection,
  TopProductsSection,
} from "./analytics-sections"
import { periodParams } from "./growth-helpers"
import {
  PeriodPicker,
  StoreGate,
  usePeriodFromUrl,
  usePeriodLabel,
} from "./growth-ui"

/** Báo cáo kinh doanh (S-046–S-051): tài chính, vận hành, tăng trưởng, top 5, xuất Excel. */
export function SellerReports() {
  const t = useTranslations("sellerGrowth.reports")
  return (
    <StoreGate title={t("title")}>
      {(store) => <ReportsContent storeId={store.storeId} />}
    </StoreGate>
  )
}

function ReportsContent({ storeId }: { storeId: string }) {
  const t = useTranslations("sellerGrowth.reports")
  const [selection, setSelection] = usePeriodFromUrl()
  const params = periodParams(selection)
  const periodLabel = usePeriodLabel(selection)
  const section = { storeId, params, periodLabel }
  return (
    <section className="space-y-6">
      <SellerPageHeader
        storeFilter
        title={t("title")}
        description={t("description")}
        actions={
          <ExportButton
            storeId={storeId}
            params={params}
            selection={selection}
          />
        }
      />
      <PeriodPicker value={selection} onChange={setSelection} />
      <FinanceSection {...section} detailed />
      <OperationsSection {...section} />
      <GrowthSection {...section} showTotals />
      <TopProductsSection {...section} />
    </section>
  )
}
