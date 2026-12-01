import { AnhaCheckout } from "@/components/anha-checkout"
import { AnhaStorefront } from "@/components/anha-storefront"

/** Nguồn báo giá nằm trong store phiên ở client nên trang không đọc query. */
export default async function CheckoutPage({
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
      <AnhaCheckout />
    </AnhaStorefront>
  )
}
