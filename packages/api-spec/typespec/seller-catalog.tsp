import "@typespec/http";
import "./buyer-account.tsp";
using TypeSpec.Http;

namespace Furniture.Shop.SellerCatalog;
alias Account = Furniture.Shop.BuyerAccount;
alias Id = Account.AddressId;
alias Errors = Account.PrivateErrors | Account.Failure<400> | Account.Failure<409>;

@minLength(1) @maxLength(100) @pattern("\\S") scalar CategoryName extends string;
model CategoryInput {
  name: CategoryName;
  parentId?: Id | null;
  @maxItems(100) productIds?: Id[];
}
model CategoryUpdate {
  name?: CategoryName;
  parentId?: Id | null;
  @maxItems(100) productIds?: Id[];
}
model Category {
  categoryId: Id;
  parentId: Id | null;
  name: string;
  productCount: int32;
}
model CategoryList { items: Category[]; }
model CategoryCreated { @statusCode statusCode: 201; @body body: Category; }

@route("/api/v1/seller/stores/{storeId}/catalog/categories")
@useAuth(BearerAuth)
interface CatalogCategories {
  @get list(@path storeId: Id): CategoryList | Errors;
  @post create(@path storeId: Id, @body body: CategoryInput): CategoryCreated | Errors;
  @patch @route("/{categoryId}") update(@path storeId: Id, @path categoryId: Id, @body body: CategoryUpdate): Category | Errors;
  @delete @route("/{categoryId}") remove(@path storeId: Id, @path categoryId: Id): Account.NoContent | Errors;
}
