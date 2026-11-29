import { AnhaStorefront } from "@/components/anha-storefront"
import { AnhaProduct } from "@/components/anha-product"
import { Link } from "@/i18n/navigation"
import { env } from "@/lib/env"
import { productDetail } from "@/lib/shop-preview-contract"

async function getProduct(id: string) {
  try {
    const response = await fetch(
      new URL(`/api/v1/products/${encodeURIComponent(id)}`, env.BACKEND_URL),
      { cache: "no-store", signal: AbortSignal.timeout(5000) }
    )
    return response.ok ? productDetail.parse(await response.json()) : null
  } catch {
    return null
  }
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ locale: string; productId: string }>
}) {
  const { locale, productId } = await params
  const product = await getProduct(productId)
  return (
    <AnhaStorefront
      search=""
      searchAction={locale === "vi" ? "/" : `/${locale}`}
    >
      <section className="anha-shop-width space-y-5 py-10">
        <Link href="/" className="text-sm font-semibold text-[#21664e]">
          ‹ Về trang chủ
        </Link>
        {product ? (
          <AnhaProduct product={product} />
        ) : (
          <h1 className="text-2xl font-semibold">
            Chưa tải được chi tiết sản phẩm
          </h1>
        )}
      </section>
    </AnhaStorefront>
  )
}
