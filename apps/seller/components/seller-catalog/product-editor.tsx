"use client"

import { useProductsGetProduct } from "@shared/api-client/shop"

import { ErrorPanel, LoadingPanel } from "./catalog-ui"
import { ProductForm } from "./product-form"
import { VariantManager } from "./variant-manager"

/** Màn hình chỉnh sửa: tải sản phẩm rồi dựng form và khu vực biến thể. */
export function ProductEditor({
  storeId,
  productId,
}: {
  storeId: string
  productId: string
}) {
  const query = useProductsGetProduct(storeId, productId)
  if (query.isPending) return <LoadingPanel />
  if (query.isError)
    return <ErrorPanel error={query.error} onRetry={() => query.refetch()} />
  const product = query.data
  return (
    // `key` theo sản phẩm để form khởi tạo lại khi đổi sang sản phẩm khác.
    <ProductForm
      key={product.productId}
      storeId={storeId}
      mode="edit"
      product={product}
    >
      <VariantManager storeId={storeId} product={product} />
    </ProductForm>
  )
}
