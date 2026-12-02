import { getTranslations } from "next-intl/server"

import { StoreRequired } from "@/components/seller-catalog/catalog-ui"
import { CategoryManager } from "@/components/seller-catalog/category-manager"
import { getSelectedStoreId } from "@/lib/selected-store-server"

export default async function Page() {
  const storeId = await getSelectedStoreId()
  if (!storeId) {
    const t = await getTranslations("sellerCatalog.categories")
    return <StoreRequired title={t("title")} />
  }
  return <CategoryManager key={storeId} storeId={storeId} />
}
