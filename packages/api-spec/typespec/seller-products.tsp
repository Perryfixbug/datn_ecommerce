import "@typespec/http";
import "./seller-account.tsp";
using TypeSpec.Http;

namespace Furniture.Shop.SellerProducts;
alias Account = Furniture.Shop.BuyerAccount;
alias Id = Account.AddressId;
alias Media = Furniture.Shop.SellerAccount.StoreMediaUrl;
alias Errors = Account.PrivateErrors | Account.Failure<400> | Account.Failure<409>;

@pattern("^(0|[1-9][0-9]{0,14})$") scalar Price extends string;
@minValue(0) scalar Stock extends int32;
@doc("Khối lượng một sản phẩm đã đóng gói (gram); tối đa 1 tấn để chặn nhập nhầm. Vượt 50 kg thì khi gửi GHN chỉ khai mức tối đa GHN nhận.")
@minValue(1) @maxValue(1000000) scalar WeightGrams extends int32;
@doc("Một cạnh kiện hàng đã đóng gói (cm); tối đa 10 m để chặn nhập nhầm. Vượt 200 cm thì khi gửi GHN chỉ khai mức tối đa GHN nhận.")
@minValue(1) @maxValue(1000) scalar DimensionCm extends int32;
model VariantInput {
  @maxLength(200) @pattern("\\S") name: string;
  @maxLength(255) @pattern("\\S") attributes: string;
  price: Price;
  stock: Stock;
  imageUrl?: Media | null;
  weightGrams: WeightGrams;
  lengthCm: DimensionCm;
  widthCm: DimensionCm;
  heightCm: DimensionCm;
}
model VariantUpdate {
  price?: Price;
  stock?: Stock;
  weightGrams?: WeightGrams;
  lengthCm?: DimensionCm;
  widthCm?: DimensionCm;
  heightCm?: DimensionCm;
  @minValue(0) version: int32;
}
model Variant extends VariantInput { variantId: Id; version: int32; wholesaleTiers: WholesaleTier[]; }
@maxLength(100) scalar ProductTag extends string;
model ProductFields {
  @maxLength(200) @pattern("\\S") name: string;
  @maxLength(5000) @pattern("\\S") description: string;
  categoryId: Id;
  @doc("Danh mục shop không trùng; chọn danh mục con thì danh mục cha được tự thêm.") @maxItems(100) shopCategoryIds?: Id[];
  @minItems(1) @maxItems(10) imageUrls: Media[];
  @maxItems(30) tags?: ProductTag[];
  @maxItems(30) specifications?: Specification[];
}
model Specification {
  @maxLength(100) @pattern("\\S") name: string;
  @maxLength(255) @pattern("\\S") value: string;
}
model ProductInput { ...ProductFields; @minItems(1) @maxItems(100) variants: VariantInput[]; }
model ProductUpdate {
  @maxLength(200) @pattern("\\S") name?: string;
  @maxLength(5000) @pattern("\\S") description?: string;
  categoryId?: Id;
  @doc("Thay toàn bộ danh mục shop; chọn danh mục con thì danh mục cha được tự thêm.") @maxItems(100) shopCategoryIds?: Id[];
  @minItems(1) @maxItems(10) imageUrls?: Media[];
  @maxItems(30) tags?: ProductTag[];
  @maxItems(30) specifications?: Specification[];
  visibility?: "Hien" | "An";
}
model ProductSummary {
  productId: Id;
  name: string;
  categoryId: Id;
  code: string | null;
  price: Price;
  stock: numeric;
  variantCount: int32;
  status: "Hien" | "An" | "Khoa";
  moderationStatus: "ChoDuyet" | "DaDuyet" | "TuChoi";
}
model Product extends ProductSummary {
  description: string | null;
  imageUrls: Media[];
  @doc("Danh mục shop hiệu lực của sản phẩm; danh mục cha của mọi danh mục con được chọn luôn có mặt.") shopCategoryIds: Id[];
  tags: string[];
  specifications: Specification[];
  variants: Variant[];
}
model ProductList { items: ProductSummary[]; nextCursor: Id | null; }
model ProductCreated { @statusCode statusCode: 201; @body body: Product; }
model VariantCreated { @statusCode statusCode: 201; @body body: Variant; }

@route("/api/v1/seller/stores/{storeId}/products")
@useAuth(BearerAuth)
interface Products {
  @get list(@path storeId: Id, @query cursor?: Id, @query @minValue(1) @maxValue(100) limit?: int32, @query @maxLength(200) search?: string, @query categoryId?: Id, @query status?: "Hien" | "An" | "Khoa", @query inStock?: "true" | "false"): ProductList | Errors;
  @post create(@path storeId: Id, @body body: ProductInput): ProductCreated | Errors;
  @get @route("/{productId}") getProduct(@path storeId: Id, @path productId: Id): Product | Errors;
  @patch @route("/{productId}") update(@path storeId: Id, @path productId: Id, @body body: ProductUpdate): Product | Errors;
  @delete @route("/{productId}") remove(@path storeId: Id, @path productId: Id): Account.NoContent | Errors;
  @post @route("/{productId}/variants") addVariant(@path storeId: Id, @path productId: Id, @body body: VariantInput): VariantCreated | Errors;
  @patch @route("/{productId}/variants/{variantId}") updateVariant(@path storeId: Id, @path productId: Id, @path variantId: Id, @body body: VariantUpdate): Variant | Errors;
  @put @route("/{productId}/wholesale-prices") setWholesalePrices(@path storeId: Id, @path productId: Id, @body body: WholesalePricingInput): WholesalePricing | Errors;
  @delete @route("/{productId}/variants/{variantId}") removeVariant(@path storeId: Id, @path productId: Id, @path variantId: Id): Account.NoContent | Errors;
}
model WholesaleTier {
  @minValue(1) @maxValue(2147483647) minQuantity: int32;
  @minValue(1) @maxValue(2147483647) maxQuantity?: int32;
  unitPrice: Price;
}
model WholesalePricingInput {
  variantId: Id;
  @minValue(0) @maxValue(2147483646) version: int32;
  @maxItems(50) tiers: WholesaleTier[];
}
model WholesalePricing {
  variantId: Id;
  version: int32;
  tiers: WholesaleTier[];
}
