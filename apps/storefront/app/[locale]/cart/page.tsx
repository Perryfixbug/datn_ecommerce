import { AnhaCart } from "@/components/anha-cart"
import { AnhaStorefront } from "@/components/anha-storefront"
import { searchActionFor } from "@/components/shop/shop-helpers"

export default async function CartPage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  return (
    <AnhaStorefront search="" searchAction={searchActionFor(locale)}>
      <AnhaCart />
    </AnhaStorefront>
  )
}
