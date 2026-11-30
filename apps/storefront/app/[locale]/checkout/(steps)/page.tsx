import { AnhaCheckout } from "@/components/anha-checkout"
import { AnhaStorefront } from "@/components/anha-storefront"
import { parseCheckoutSource } from "@/components/commerce/checkout-helpers"

export default async function CheckoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{
    items?: string | string[]
    buyNow?: string | string[]
  }>
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams])
  return (
    <AnhaStorefront
      search=""
      searchAction={locale === "vi" ? "/" : `/${locale}`}
    >
      <AnhaCheckout source={parseCheckoutSource(query)} />
    </AnhaStorefront>
  )
}
