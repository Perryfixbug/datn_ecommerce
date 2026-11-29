import { AnhaCart } from "@/components/anha-cart"
import { AnhaStorefront } from "@/components/anha-storefront"

export default async function CartPage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  return (
    <AnhaStorefront
      search=""
      searchAction={locale === "vi" ? "/" : `/${locale}`}
    >
      <AnhaCart />
    </AnhaStorefront>
  )
}
