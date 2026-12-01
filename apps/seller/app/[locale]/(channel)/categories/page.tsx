import { getTranslations } from "next-intl/server"

import { parseId } from "@/components/seller-catalog/catalog-format"
import { StoreRequired } from "@/components/seller-catalog/catalog-ui"
import { CategoryManager } from "@/components/seller-catalog/category-manager"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

export default async function Page({
  searchParams,
}: {
  searchParams: SearchParams
}) {
  const storeId = parseId((await searchParams).store)
  if (!storeId) {
    const t = await getTranslations("sellerCatalog.categories")
    return <StoreRequired title={t("title")} auto />
  }
  return <CategoryManager key={storeId} storeId={storeId} />
}
