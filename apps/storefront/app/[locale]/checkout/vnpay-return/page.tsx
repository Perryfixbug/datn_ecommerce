import { AnhaStorefront } from "@/components/anha-storefront"
import { vnpayParams } from "@/components/commerce/checkout-helpers"
import { VnpayReturn } from "@/components/commerce/vnpay-return"

/** Return URL của VNPay: chuyển nguyên tham số `vnp_*` cho backend xác minh. */
export default async function VnpayReturnPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams])
  return (
    <AnhaStorefront
      search=""
      searchAction={locale === "vi" ? "/" : `/${locale}`}
    >
      <VnpayReturn params={vnpayParams(query)} />
    </AnhaStorefront>
  )
}
