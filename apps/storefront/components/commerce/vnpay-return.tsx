"use client"

import {
  getBuyerOrdersListBuyerOrdersQueryKey,
  getShopCartGetCartQueryKey,
  useCheckoutVerifyVnpayReturn,
} from "@shared/api-client/shop"
import { useQueryClient } from "@tanstack/react-query"
import { Check, Clock, X } from "lucide-react"
import { useTranslations } from "next-intl"
import { useEffect } from "react"

import { Link } from "@/i18n/navigation"

import { failureText, formatMoney, readFailure } from "./commerce-helpers"
import { LoadError, outlineButton, pillButton } from "./commerce-ui"

// Kết quả thanh toán VNPay sau khi người mua được chuyển về storefront (C-035).
// Trạng thái lấy từ backend; responseCode chỉ để hiển thị.

export function VnpayReturn({ params }: { params: Record<string, string> }) {
  const t = useTranslations("commerce")
  const client = useQueryClient()
  const hasParams = Object.keys(params).length > 0
  const query = useCheckoutVerifyVnpayReturn(params, {
    query: { enabled: hasParams, retry: false, staleTime: Infinity },
  })
  const result = query.data
  const status = result?.paymentStatus

  // Thanh toán thất bại/hủy đưa sản phẩm về giỏ (R-20): làm mới giỏ và đơn.
  useEffect(() => {
    if (!status) return
    void client.invalidateQueries({ queryKey: getShopCartGetCartQueryKey() })
    void client.invalidateQueries({
      queryKey: getBuyerOrdersListBuyerOrdersQueryKey(),
    })
  }, [client, status])

  const Icon = status === "ThanhCong" ? Check : status === "Cho" ? Clock : X
  const failed = status === "ThatBai" || status === "Huy"

  return (
    <section className="anha-shop-width py-12 text-[#252821]">
      <div className="mx-auto grid max-w-[600px] justify-items-center gap-3 text-center">
        <h1 className="sr-only">{t("vnpay.title")}</h1>
        {!hasParams && <LoadError message={t("vnpay.missing")} />}
        {query.isLoading && <p role="status">{t("vnpay.verifying")}</p>}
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
              {t(`vnpay.status.${status}`)}
            </p>
            <p className="text-sm text-[#6b6863]">
              {t(`vnpay.body.${status}`)}
            </p>
            <p className="text-sm font-semibold text-[#247456]">
              {t("checkout.orderCode", { code: result.orderCode })}
            </p>
            <p className="text-sm">
              {t("vnpay.total", { total: formatMoney(result.total) })}
            </p>
            <p className="text-xs text-[#6b6863]">
              {t("vnpay.responseCode", { code: result.responseCode })}
            </p>
          </>
        )}
        <div className="mt-2 flex flex-wrap justify-center gap-3">
          {failed ? (
            <Link href="/cart" className={pillButton}>
              {t("vnpay.backCart")}
            </Link>
          ) : (
            <Link href="/" className={pillButton}>
              {t("common.continueShopping")}
            </Link>
          )}
          <Link href="/orders" className={outlineButton}>
            {t("checkout.viewOrders")}
          </Link>
        </div>
      </div>
    </section>
  )
}
