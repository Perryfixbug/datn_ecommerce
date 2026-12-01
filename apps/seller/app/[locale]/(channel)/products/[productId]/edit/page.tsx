import { getTranslations } from "next-intl/server"
import { notFound } from "next/navigation"

import { parseId } from "@/components/seller-catalog/catalog-format"
import { StoreRequired } from "@/components/seller-catalog/catalog-ui"
import { ProductEditor } from "@/components/seller-catalog/product-editor"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ productId: string }>
  searchParams: SearchParams
}) {
  const [{ productId: rawProductId }, query] = await Promise.all([
    params,
    searchParams,
  ])
  const productId = parseId(rawProductId)
  if (!productId) notFound()
  const storeId = parseId(query.store)
  if (!storeId) {
    const t = await getTranslations("sellerCatalog.form")
    return <StoreRequired title={t("editTitle")} />
  }
  return (
    <ProductEditor
      key={`${storeId}-${productId}`}
      storeId={storeId}
      productId={productId}
    />
  )
}
