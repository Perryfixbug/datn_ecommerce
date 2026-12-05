import { getTranslations } from "next-intl/server"

import { StoreRequired } from "@/components/seller-catalog/catalog-ui"
import { ProductForm } from "@/components/seller-catalog/product-form"
import { getSelectedStoreId } from "@/lib/selected-store-server"

export default async function Page() {
  const storeId = await getSelectedStoreId()
  if (!storeId) {
    const t = await getTranslations("sellerCatalog.form")
    return <StoreRequired title={t("createTitle")} />
  }
  return <ProductForm key={storeId} storeId={storeId} mode="create" />
}
