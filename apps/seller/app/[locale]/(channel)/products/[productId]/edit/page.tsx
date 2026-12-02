import { getTranslations } from "next-intl/server"
import { notFound } from "next/navigation"

import { parseId } from "@/components/seller-catalog/catalog-format"
import { StoreRequired } from "@/components/seller-catalog/catalog-ui"
import { ProductEditor } from "@/components/seller-catalog/product-editor"
import { getSelectedStoreId } from "@/lib/selected-store-server"

export default async function Page({
  params,
}: {
  params: Promise<{ productId: string }>
}) {
  const { productId: rawProductId } = await params
  const productId = parseId(rawProductId)
  if (!productId) notFound()
  const storeId = await getSelectedStoreId()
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
