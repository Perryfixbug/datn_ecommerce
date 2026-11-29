import { getTranslations } from "next-intl/server"

import { parseId } from "@/components/seller-catalog/catalog-format"
import { StoreRequired } from "@/components/seller-catalog/catalog-ui"
import { ProductForm } from "@/components/seller-catalog/product-form"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

export default async function Page({
  searchParams,
}: {
  searchParams: SearchParams
}) {
  const storeId = parseId((await searchParams).store)
  if (!storeId) {
    const t = await getTranslations("sellerCatalog.form")
    return <StoreRequired title={t("createTitle")} />
  }
  return <ProductForm key={storeId} storeId={storeId} mode="create" />
}
