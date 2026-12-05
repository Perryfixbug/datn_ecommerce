import { getTranslations } from "next-intl/server"

import {
  parseId,
  parseProductTab,
} from "@/components/seller-catalog/catalog-format"
import { StoreRequired } from "@/components/seller-catalog/catalog-ui"
import { ProductList } from "@/components/seller-catalog/product-list"
import { getSelectedStoreId } from "@/lib/selected-store-server"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

export default async function Page({
  searchParams,
}: {
  searchParams: SearchParams
}) {
  const params = await searchParams
  const storeId = await getSelectedStoreId()
  if (!storeId) {
    const t = await getTranslations("sellerCatalog.products")
    return <StoreRequired title={t("title")} />
  }
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 200) : ""
  return (
    <ProductList
      key={storeId}
      storeId={storeId}
      tab={parseProductTab(params.tab)}
      search={q}
      cursor={parseId(params.cursor)}
    />
  )
}
