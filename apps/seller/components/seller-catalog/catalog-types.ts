import type {
  CatalogCategoriesCreateMutationBody,
  CatalogCategoriesListQueryResult,
  CatalogCategoriesUpdateMutationBody,
  productsList,
  ProductsAddVariantMutationBody,
  ProductsCreateMutationBody,
  ProductsGetProductQueryResult,
  ProductsListQueryResult,
  ProductsUpdateMutationBody,
  ProductsUpdateVariantMutationBody,
} from "@shared/api-client/shop"

// Kiểu hợp đồng suy ra từ alias mà client sinh tự động có export (entry
// `@shared/api-client/shop` không re-export thư mục models).

export type SellerProductsProductSummary =
  ProductsListQueryResult["items"][number]
export type SellerProductsProduct = ProductsGetProductQueryResult
export type SellerProductsVariant = SellerProductsProduct["variants"][number]
export type SellerProductsWholesaleTier =
  SellerProductsVariant["wholesaleTiers"][number]
export type SellerProductsProductSummaryStatus =
  SellerProductsProductSummary["status"]
export type SellerProductsProductSummaryModerationStatus =
  SellerProductsProductSummary["moderationStatus"]
export type ProductsListParams = NonNullable<Parameters<typeof productsList>[1]>
export type SellerProductsProductInput = ProductsCreateMutationBody
export type SellerProductsProductUpdate = ProductsUpdateMutationBody
export type SellerProductsVariantInput = ProductsAddVariantMutationBody
export type SellerProductsVariantUpdate = ProductsUpdateVariantMutationBody
export type SellerCatalogCategory =
  CatalogCategoriesListQueryResult["items"][number]
export type SellerCatalogCategoryInput = CatalogCategoriesCreateMutationBody
export type SellerCatalogCategoryUpdate = CatalogCategoriesUpdateMutationBody
