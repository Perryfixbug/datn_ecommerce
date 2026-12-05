"use client"

import {
  getBuyerWalletGetSummaryQueryKey,
  getBuyerWalletListTransactionsQueryKey,
  useBuyerWalletVerifyTopUpReturn,
} from "@shared/api-client/shop"
import { useQueryClient } from "@tanstack/react-query"
import { Check, Clock, X } from "lucide-react"
import { useTranslations } from "next-intl"
import { useEffect } from "react"

import { Link } from "@/i18n/navigation"

import { failureText, formatMoney, readFailure } from "./commerce-helpers"
import { LoadError, outlineButton, pillButton } from "./commerce-ui"

// Kết quả nạp Ví Anhà sau khi VNPay chuyển người mua về storefront.
// Trạng thái và số dư lấy từ backend; responseCode chỉ để hiển thị.

export function WalletTopUpReturn({
  params,
}: {
  params: Record<string, string>
}) {
  const t = useTranslations("commerce")
  const client = useQueryClient()
  const query = useBuyerWalletVerifyTopUpReturn(params, {
    query: { retry: false, staleTime: Infinity },
  })
  const result = query.data
  const status = result?.status

  useEffect(() => {
    if (!status) return
    void client.invalidateQueries({
      queryKey: getBuyerWalletGetSummaryQueryKey(),
    })
    void client.invalidateQueries({
      queryKey: getBuyerWalletListTransactionsQueryKey(),
    })
  }, [client, status])

  const Icon =
    status === "ThanhCong" ? Check : status === "DangXuLy" ? Clock : X
  const failed = status === "ThatBai"

  return (
    <section className="anha-shop-width py-12 text-[#252821]">
      <div className="mx-auto grid max-w-[600px] justify-items-center gap-3 text-center">
        <h1 className="sr-only">{t("wallet.topUpReturn.title")}</h1>
        {query.isLoading && (
          <p role="status">{t("wallet.topUpReturn.verifying")}</p>
        )}
        {query.isError && (
          <LoadError
            message={failureText(readFailure(query.error), (key) =>
              t(`common.${key}`)
            )}
            retry={() => void query.refetch()}
          />
        )}
        {result && status && (
          <>
            <span
              className={`grid size-14 place-items-center rounded-full ${failed ? "bg-[#fbe9e7] text-[#b42318]" : "bg-[#e3efe8] text-[#247456]"}`}
            >
              <Icon size={24} aria-hidden />
            </span>
            <p className="text-3xl font-bold tracking-tight" role="status">
              {t(`wallet.topUpReturn.status.${status}`)}
            </p>
            <p className="text-sm">
              {t("wallet.topUpReturn.amount", {
                amount: formatMoney(result.amount),
              })}
            </p>
            <p className="text-sm font-semibold text-[#247456]">
              {t("wallet.topUpReturn.available", {
                available: formatMoney(result.available),
              })}
            </p>
            <p className="text-xs text-[#6b6863]">
              {t("wallet.code", { code: result.code })} ·{" "}
              {t("vnpay.responseCode", { code: result.responseCode })}
            </p>
          </>
        )}
        <div className="mt-2 flex flex-wrap justify-center gap-3">
          <Link href="/wallet" className={pillButton}>
            {t("wallet.topUpReturn.backWallet")}
          </Link>
          <Link href="/" className={outlineButton}>
            {t("common.continueShopping")}
          </Link>
        </div>
      </div>
    </section>
  )
}
