"use client"

import { useSellerSupportCasesListSellerCases } from "@shared/api-client/shop"
import { keepPreviousData } from "@tanstack/react-query"
import { useLocale, useTranslations } from "next-intl"

import { SellerQueryError } from "@/components/seller/seller-query-state"
import {
  SellerBadge,
  SellerCard,
  SellerNotice,
  SellerPageHeader,
  sellerButton,
} from "@/components/seller/seller-ui"
import { Link, useRouter } from "@/i18n/navigation"

import {
  disputeHref,
  disputeStatusTone,
  type SellerDisputeStatus,
} from "./seller-engage-helpers"
import {
  EngageLoading,
  EngagePager,
  FilterPills,
  formatDateTime,
  useCursorStack,
} from "./seller-engage-ui"

const PAGE_SIZE = 20

export function DisputeStatusBadge({
  status,
}: {
  status: SellerDisputeStatus
}) {
  const t = useTranslations("sellerEngage.disputes.status")
  return <SellerBadge tone={disputeStatusTone(status)}>{t(status)}</SellerBadge>
}

/** S-044: tranh chấp hoàn hàng của gian hàng (mở khi shop từ chối hoàn, R-24). */
export function SellerDisputes({
  storeId,
  status,
}: {
  storeId: string
  status?: SellerDisputeStatus
}) {
  const t = useTranslations("sellerEngage.disputes")
  const locale = useLocale()
  const router = useRouter()
  const pager = useCursorStack()
  const query = useSellerSupportCasesListSellerCases(
    storeId,
    {
      limit: PAGE_SIZE,
      ...(pager.cursor ? { cursor: pager.cursor } : {}),
      ...(status ? { status } : {}),
    },
    { query: { retry: false, placeholderData: keepPreviousData } }
  )
  const data = query.data
  const items = data?.items ?? []

  return (
    <section className="space-y-6">
      <SellerPageHeader
        storeFilter
        title={t("title")}
        description={t("description")}
      />
      <FilterPills
        label={t("statusFilter")}
        value={status ?? "all"}
        options={(["all", "ChoXuLy", "DaXuLy"] as const).map((value) => ({
          value,
          label: t(`status.${value}`),
        }))}
        onChange={(value) =>
          router.push({
            pathname: "/disputes",
            query:
              value === "all"
                ? { store: storeId }
                : { store: storeId, status: value },
          })
        }
      />
      {query.isPending ? (
        <EngageLoading />
      ) : query.isError && !data ? (
        <SellerQueryError
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : data ? (
        <>
          {query.isError && (
            <SellerQueryError
              error={query.error}
              onRetry={() => void query.refetch()}
            />
          )}
          {items.length ? (
            <ul className="space-y-3" aria-busy={query.isFetching}>
              {items.map((item) => (
                <SellerCard key={item.caseId} as="li">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="text-[#252821]">
                          {t("caseTitle", { id: item.caseId })}
                        </strong>
                        <DisputeStatusBadge status={item.status} />
                      </div>
                      <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                        <Field
                          label={t("order")}
                          value={
                            item.subject.orderCode ??
                            (item.subject.orderId
                              ? `#${item.subject.orderId}`
                              : null)
                          }
                        />
                        <Field
                          label={t("product")}
                          value={item.subject.productName}
                        />
                        <Field label={t("buyer")} value={item.buyerName} />
                        <Field
                          label={t("openedAt")}
                          value={formatDateTime(item.createdAt, locale)}
                        />
                        {item.closedAt && (
                          <Field
                            label={t("closedAt")}
                            value={formatDateTime(item.closedAt, locale)}
                          />
                        )}
                      </dl>
                    </div>
                    <Link
                      href={disputeHref(item.caseId, storeId)}
                      className={sellerButton.small}
                    >
                      {t("view")}
                    </Link>
                  </div>
                </SellerCard>
              ))}
            </ul>
          ) : (
            <SellerNotice>
              {status ? t("emptyFiltered") : t("empty")}
            </SellerNotice>
          )}
          <EngagePager
            summary={t("count", { count: data.total })}
            pager={pager}
            nextCursor={data.nextCursor}
            disabled={query.isFetching}
          />
        </>
      ) : null}
    </section>
  )
}

function Field({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex gap-2">
      <dt className="text-[#6b6863]">{label}:</dt>
      <dd className="min-w-0 truncate text-[#252821]">{value ?? "—"}</dd>
    </div>
  )
}
