"use client"

import {
  getSellerMarketingAnalyticsGetMarketingQueryKey,
  getStoreVouchersGetVoucherQueryKey,
  getStoreVouchersListQueryKey,
  useStoreVouchersEnd,
  useStoreVouchersGetVoucher,
} from "@shared/api-client/shop"
import { useQueryClient } from "@tanstack/react-query"
import { ChevronLeft } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"

import { Link } from "@/i18n/navigation"

import { sellerHref } from "../seller/seller-helpers"
import {
  SellerQueryError,
  useSellerMutationErrorMessage,
} from "../seller/seller-query-state"
import {
  SellerBadge,
  SellerCard,
  SellerNotice,
  SellerPageHeader,
  sellerButton,
} from "../seller/seller-ui"
import { canEndVoucher, formatVnd, voucherStatusTone } from "./growth-helpers"
import { CardLoading, ConfirmDialog, KpiTile, StoreGate } from "./growth-ui"
import { useVoucherDiscountLabel } from "./voucher-list"

export function SellerVoucherDetail({ voucherId }: { voucherId: string }) {
  const t = useTranslations("sellerGrowth.voucherDetail")
  return (
    <StoreGate title={t("title")}>
      {(store) => (
        <VoucherDetail storeId={store.storeId} voucherId={voucherId} />
      )}
    </StoreGate>
  )
}

export function VoucherDetail({
  storeId,
  voucherId,
}: {
  storeId: string
  voucherId: string
}) {
  const t = useTranslations("sellerGrowth.voucherDetail")
  const tv = useTranslations("sellerGrowth.vouchers")
  const format = useFormatter()
  const queryClient = useQueryClient()
  const mutationError = useSellerMutationErrorMessage()
  const discountLabel = useVoucherDiscountLabel()
  const [confirming, setConfirming] = useState(false)
  const query = useStoreVouchersGetVoucher(storeId, voucherId)
  const end = useStoreVouchersEnd({
    mutation: {
      onSuccess: async (voucher) => {
        queryClient.setQueryData(
          getStoreVouchersGetVoucherQueryKey(storeId, voucherId),
          voucher
        )
        setConfirming(false)
        toast.success(t("ended"))
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: getStoreVouchersListQueryKey(storeId),
          }),
          queryClient.invalidateQueries({
            queryKey: getSellerMarketingAnalyticsGetMarketingQueryKey(storeId),
          }),
        ])
      },
      onError: (error) => toast.error(mutationError(error, t("endFailed"))),
    },
  })
  const voucher = query.data
  const dateTime = (value: string) =>
    format.dateTime(new Date(value), {
      dateStyle: "medium",
      timeStyle: "short",
    })

  return (
    <section className="space-y-6">
      <Link
        href={sellerHref("/vouchers", storeId)}
        className="inline-flex items-center gap-1 text-sm font-semibold text-[#247456] hover:underline"
      >
        <ChevronLeft size={16} aria-hidden />
        {t("back")}
      </Link>
      {query.isPending && <CardLoading rows={3} />}
      {query.isError && (
        <SellerQueryError error={query.error} onRetry={() => query.refetch()} />
      )}
      {voucher && (
        <>
          <SellerPageHeader
            title={
              <span className="flex flex-wrap items-center gap-3">
                {voucher.name}
                <SellerBadge tone={voucherStatusTone(voucher.status)}>
                  {tv(`status.${voucher.status}`)}
                </SellerBadge>
              </span>
            }
            description={t("code", { code: voucher.code })}
            actions={
              canEndVoucher(voucher.status) && (
                <button
                  type="button"
                  className={sellerButton.danger}
                  onClick={() => setConfirming(true)}
                >
                  {t("end")}
                </button>
              )
            }
          />
          <SellerNotice>{tv("noEditNotice")}</SellerNotice>
          <SellerCard title={t("info")}>
            <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <KpiTile label={t("discount")} value={discountLabel(voucher)} />
              <KpiTile
                label={t("minOrderValue")}
                value={formatVnd(voucher.minOrderValue)}
              />
              <KpiTile
                label={t("usage")}
                value={tv("usage", {
                  used: voucher.usedCount,
                  limit: voucher.usageLimit,
                })}
                footer={
                  <span className="text-xs text-[#6b6863]">
                    {t("perBuyer")}
                  </span>
                }
              />
              <KpiTile
                label={t("startsAt")}
                value={dateTime(voucher.startsAt)}
              />
              <KpiTile label={t("endsAt")} value={dateTime(voucher.endsAt)} />
              <KpiTile
                label={t("createdAt")}
                value={dateTime(voucher.createdAt)}
              />
            </dl>
          </SellerCard>
          <ConfirmDialog
            open={confirming}
            onOpenChange={setConfirming}
            title={t("confirmTitle", { code: voucher.code })}
            description={t("confirmBody")}
            confirmLabel={t("end")}
            pending={end.isPending}
            onConfirm={() => end.mutate({ storeId, voucherId })}
          />
        </>
      )}
    </section>
  )
}
