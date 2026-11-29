import { AnhaCheckout } from "@/components/anha-checkout"
import { AnhaStorefront } from "@/components/anha-storefront"

export default async function CheckoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ items?: string }>
}) {
  const [{ locale }, { items }] = await Promise.all([params, searchParams])
  const ids =
    typeof items === "string"
      ? [
          ...new Set(
            items.split(",").filter((id) => /^[1-9][0-9]{0,18}$/.test(id))
          ),
        ].slice(0, 100)
      : []
  return (
    <AnhaStorefront
      search=""
      searchAction={locale === "vi" ? "/" : `/${locale}`}
    >
      <AnhaCheckout items={ids} />
    </AnhaStorefront>
  )
}
