import { AnhaStorefront } from "@/components/anha-storefront"
import { vnpayParams } from "@/components/commerce/checkout-helpers"
import { VnpayReturn } from "@/components/commerce/vnpay-return"
import { isTopUpReturn } from "@/components/commerce/wallet-helpers"
import { WalletTopUpReturn } from "@/components/commerce/wallet-top-up-return"

/**
 * Return URL của VNPay: chuyển nguyên tham số `vnp_*` cho backend xác minh. Phiên nạp
 * Ví Anhà (vnp_TxnRef tiền tố NAP) dùng chung Return URL với thanh toán đơn hàng.
 */
export default async function VnpayReturnPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams])
  const vnp = vnpayParams(query)
  return (
    <AnhaStorefront
      search=""
      searchAction={locale === "vi" ? "/" : `/${locale}`}
    >
      {isTopUpReturn(vnp) ? (
        <WalletTopUpReturn params={vnp} />
      ) : (
        <VnpayReturn params={vnp} />
      )}
    </AnhaStorefront>
  )
}
